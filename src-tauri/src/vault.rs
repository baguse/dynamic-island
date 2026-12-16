use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use hmac::Hmac;
use pbkdf2::pbkdf2;
use rand::{rngs::OsRng, RngCore};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const PBKDF2_ITERATIONS: u32 = 100_000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct VaultEntry {
    pub id: String,
    pub service: String,
    pub username: String,
    pub password: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default = "default_category")]
    pub category: String,
    pub updated_at: u64,
}

fn default_category() -> String {
    "General".to_string()
}

#[derive(Debug, Clone, Deserialize)]
pub struct SaveVaultEntryInput {
    pub id: Option<String>,
    pub service: String,
    pub username: String,
    pub password: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default = "default_category")]
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultStatus {
    pub initialized: bool,
    pub unlocked: bool,
    pub entry_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedEnvelope {
    pub version: u8,
    pub kdf: String,
    pub iterations: u32,
    pub salt: String,
    pub nonce: String,
    pub ciphertext: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PasswordGenOptions {
    pub length: usize,
    pub uppercase: bool,
    pub lowercase: bool,
    pub numbers: bool,
    pub symbols: bool,
    #[serde(default)]
    pub exclude_ambiguous: bool,
}

#[derive(Default)]
struct VaultRuntimeState {
    unlocked_key: Option<[u8; 32]>,
    entries: Vec<VaultEntry>,
}

pub struct VaultManager {
    state: Mutex<VaultRuntimeState>,
    vault_path: PathBuf,
}

impl VaultManager {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(VaultRuntimeState::default()),
            vault_path: crate::settings::get_config_dir().join("vault.enc"),
        }
    }

    #[cfg(test)]
    pub fn with_path(path: PathBuf) -> Self {
        Self {
            state: Mutex::new(VaultRuntimeState::default()),
            vault_path: path,
        }
    }

    pub fn status(&self) -> VaultStatus {
        let guard = self.state.lock().unwrap();
        VaultStatus {
            initialized: self.vault_path.exists(),
            unlocked: guard.unlocked_key.is_some(),
            entry_count: if guard.unlocked_key.is_some() {
                guard.entries.len()
            } else {
                0
            },
        }
    }

    pub fn setup(&self, master_password: &str) -> Result<VaultStatus, String> {
        if master_password.chars().count() < 6 {
            return Err("Master password must be at least 6 characters".to_string());
        }
        if self.vault_path.exists() {
            return Err("Vault already exists. Unlock it instead.".to_string());
        }

        let mut salt = [0u8; 16];
        OsRng.fill_bytes(&mut salt);
        let key = derive_key(master_password, &salt, PBKDF2_ITERATIONS);
        let entries: Vec<VaultEntry> = Vec::new();
        write_encrypted_file(&self.vault_path, &key, &salt, PBKDF2_ITERATIONS, &entries)?;

        let mut guard = self.state.lock().unwrap();
        guard.unlocked_key = Some(key);
        guard.entries = entries;
        Ok(VaultStatus {
            initialized: true,
            unlocked: true,
            entry_count: 0,
        })
    }

    pub fn unlock(&self, master_password: &str) -> Result<Vec<VaultEntry>, String> {
        if !self.vault_path.exists() {
            return Err("Vault not initialized yet".to_string());
        }
        let raw = fs::read_to_string(&self.vault_path)
            .map_err(|e| format!("Failed to read vault file: {}", e))?;
        let env: EncryptedEnvelope = serde_json::from_str(&raw)
            .map_err(|e| format!("Corrupted vault file: {}", e))?;
        let (key, entries) = decrypt_envelope(&env, master_password)?;

        let mut guard = self.state.lock().unwrap();
        guard.unlocked_key = Some(key);
        guard.entries = entries.clone();
        Ok(entries)
    }

    pub fn lock(&self) -> VaultStatus {
        let mut guard = self.state.lock().unwrap();
        if let Some(ref mut k) = guard.unlocked_key {
            k.fill(0);
        }
        guard.unlocked_key = None;
        guard.entries.clear();
        VaultStatus {
            initialized: self.vault_path.exists(),
            unlocked: false,
            entry_count: 0,
        }
    }

    pub fn list_entries(&self) -> Result<Vec<VaultEntry>, String> {
        let guard = self.state.lock().unwrap();
        if guard.unlocked_key.is_none() {
            return Err("Vault is locked".to_string());
        }
        Ok(guard.entries.clone())
    }

    pub fn save_entry(&self, input: SaveVaultEntryInput) -> Result<VaultEntry, String> {
        let service = input.service.trim().to_string();
        if service.is_empty() {
            return Err("Service / title is required".to_string());
        }
        if input.password.is_empty() {
            return Err("Password cannot be empty".to_string());
        }

        let mut guard = self.state.lock().unwrap();
        let key = guard
            .unlocked_key
            .ok_or_else(|| "Vault is locked".to_string())?;

        let now = now_epoch_secs();
        let entry_id = match input.id {
            Some(ref id) if !id.trim().is_empty() => id.trim().to_string(),
            _ => format!("pw-{}", now_epoch_nanos()),
        };

        let entry = VaultEntry {
            id: entry_id.clone(),
            service,
            username: input.username.trim().to_string(),
            password: input.password,
            url: input.url.trim().to_string(),
            notes: input.notes.trim().to_string(),
            category: if input.category.trim().is_empty() {
                "General".to_string()
            } else {
                input.category.trim().to_string()
            },
            updated_at: now,
        };

        if let Some(pos) = guard.entries.iter().position(|e| e.id == entry_id) {
            guard.entries[pos] = entry.clone();
        } else {
            guard.entries.insert(0, entry.clone());
        }

        persist_with_fresh_salt(&self.vault_path, &key, &guard.entries)?;
        Ok(entry)
    }

    pub fn delete_entry(&self, id: &str) -> Result<(), String> {
        let mut guard = self.state.lock().unwrap();
        let key = guard
            .unlocked_key
            .ok_or_else(|| "Vault is locked".to_string())?;
        guard.entries.retain(|e| e.id != id);
        persist_with_fresh_salt(&self.vault_path, &key, &guard.entries)
    }

    pub fn export_encrypted(&self, export_password: &str) -> Result<String, String> {
        if export_password.chars().count() < 4 {
            return Err("Export master password must be at least 4 characters".to_string());
        }
        let guard = self.state.lock().unwrap();
        if guard.unlocked_key.is_none() {
            return Err("Unlock the vault before exporting".to_string());
        }
        let mut salt = [0u8; 16];
        OsRng.fill_bytes(&mut salt);
        let export_key = derive_key(export_password, &salt, PBKDF2_ITERATIONS);
        let env = encrypt_entries(&export_key, &salt, PBKDF2_ITERATIONS, &guard.entries)?;
        serde_json::to_string_pretty(&env).map_err(|e| format!("Failed to serialize export: {}", e))
    }

    pub fn import_encrypted(
        &self,
        payload: &str,
        import_password: &str,
        merge: bool,
    ) -> Result<Vec<VaultEntry>, String> {
        let mut guard = self.state.lock().unwrap();
        let key = guard
            .unlocked_key
            .ok_or_else(|| "Unlock the vault before importing".to_string())?;

        let env: EncryptedEnvelope = serde_json::from_str(payload.trim())
            .map_err(|_| "Invalid .divault backup JSON format".to_string())?;
        let (_, imported) = decrypt_envelope(&env, import_password)?;

        if merge {
            for item in imported {
                if let Some(pos) = guard.entries.iter().position(|e| {
                    e.id == item.id
                        || (e.service.eq_ignore_ascii_case(&item.service)
                            && e.username.eq_ignore_ascii_case(&item.username))
                }) {
                    guard.entries[pos] = item;
                } else {
                    guard.entries.push(item);
                }
            }
        } else {
            guard.entries = imported;
        }

        persist_with_fresh_salt(&self.vault_path, &key, &guard.entries)?;
        Ok(guard.entries.clone())
    }
}

pub fn generate_strong_password(opts: &PasswordGenOptions) -> Result<String, String> {
    let len = opts.length.clamp(6, 128);
    let mut pools: Vec<Vec<u8>> = Vec::new();
    let filter_ambiguous = |chars: &[u8]| -> Vec<u8> {
        if !opts.exclude_ambiguous {
            return chars.to_vec();
        }
        chars
            .iter()
            .copied()
            .filter(|c| !matches!(c, b'0' | b'O' | b'o' | b'1' | b'l' | b'I'))
            .collect()
    };

    if opts.uppercase {
        pools.push(filter_ambiguous(b"ABCDEFGHIJKLMNOPQRSTUVWXYZ"));
    }
    if opts.lowercase {
        pools.push(filter_ambiguous(b"abcdefghijklmnopqrstuvwxyz"));
    }
    if opts.numbers {
        pools.push(filter_ambiguous(b"0123456789"));
    }
    if opts.symbols {
        pools.push(b"!@#$%^&*()-_=+[]{}|;:,.<>?".to_vec());
    }

    if pools.is_empty() {
        return Err("Select at least one character set".to_string());
    }

    let combined: Vec<u8> = pools.iter().flatten().copied().collect();
    let mut chars: Vec<u8> = Vec::with_capacity(len);

    // Guarantee at least one character from each enabled pool
    for pool in &pools {
        if chars.len() < len {
            chars.push(pick_random_byte(pool));
        }
    }
    while chars.len() < len {
        chars.push(pick_random_byte(&combined));
    }

    // Fisher-Yates shuffle using OS CSPRNG
    for i in (1..chars.len()).rev() {
        let j = random_index(i + 1);
        chars.swap(i, j);
    }

    Ok(String::from_utf8_lossy(&chars).to_string())
}

fn random_index(bound: usize) -> usize {
    let mut buf = [0u8; 8];
    OsRng.fill_bytes(&mut buf);
    (u64::from_le_bytes(buf) as usize) % bound
}

fn pick_random_byte(pool: &[u8]) -> u8 {
    pool[random_index(pool.len())]
}

fn derive_key(password: &str, salt: &[u8], iterations: u32) -> [u8; 32] {
    let mut key = [0u8; 32];
    let _ = pbkdf2::<Hmac<Sha256>>(password.as_bytes(), salt, iterations, &mut key);
    key
}

fn encrypt_entries(
    key: &[u8; 32],
    salt: &[u8],
    iterations: u32,
    entries: &[VaultEntry],
) -> Result<EncryptedEnvelope, String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| format!("Cipher init error: {}", e))?;
    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let plaintext = serde_json::to_vec(entries)
        .map_err(|e| format!("Failed to serialize vault entries: {}", e))?;
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_ref())
        .map_err(|e| format!("Encryption failed: {}", e))?;

    Ok(EncryptedEnvelope {
        version: 1,
        kdf: "pbkdf2-sha256".to_string(),
        iterations,
        salt: encode_hex(salt),
        nonce: encode_hex(&nonce_bytes),
        ciphertext: encode_hex(&ciphertext),
    })
}

fn decrypt_envelope(
    env: &EncryptedEnvelope,
    password: &str,
) -> Result<([u8; 32], Vec<VaultEntry>), String> {
    if env.version != 1 {
        return Err(format!("Unsupported vault format version {}", env.version));
    }
    let salt = decode_hex(&env.salt)?;
    let nonce_bytes = decode_hex(&env.nonce)?;
    let ciphertext = decode_hex(&env.ciphertext)?;
    if nonce_bytes.len() != 12 {
        return Err("Invalid nonce length in vault".to_string());
    }

    let iterations = env.iterations.max(10_000);
    let key = derive_key(password, &salt, iterations);
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|e| format!("Cipher init error: {}", e))?;
    let plaintext = cipher
        .decrypt(Nonce::from_slice(&nonce_bytes), ciphertext.as_ref())
        .map_err(|_| "Incorrect master password or corrupted vault".to_string())?;

    let entries: Vec<VaultEntry> = serde_json::from_slice(&plaintext)
        .map_err(|e| format!("Failed to parse decrypted vault: {}", e))?;
    Ok((key, entries))
}

fn write_encrypted_file(
    path: &Path,
    key: &[u8; 32],
    salt: &[u8],
    iterations: u32,
    entries: &[VaultEntry],
) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create vault dir: {}", e))?;
    }
    let env = encrypt_entries(key, salt, iterations, entries)?;
    let json = serde_json::to_string_pretty(&env)
        .map_err(|e| format!("Failed to serialize vault: {}", e))?;
    fs::write(path, json).map_err(|e| format!("Failed to write vault file: {}", e))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

fn persist_with_fresh_salt(
    path: &Path,
    key: &[u8; 32],
    entries: &[VaultEntry],
) -> Result<(), String> {
    // Reuse existing salt in the file so the same derived key unlocks it next launch
    let raw = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read existing vault header: {}", e))?;
    let existing: EncryptedEnvelope = serde_json::from_str(&raw)
        .map_err(|e| format!("Corrupted vault header: {}", e))?;
    let salt = decode_hex(&existing.salt)?;
    write_encrypted_file(path, key, &salt, existing.iterations, entries)
}

fn encode_hex(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push_str(&format!("{:02x}", b));
    }
    s
}

fn decode_hex(hex: &str) -> Result<Vec<u8>, String> {
    let trimmed = hex.trim();
    if trimmed.len() % 2 != 0 {
        return Err("Invalid hex length".to_string());
    }
    let mut out = Vec::with_capacity(trimmed.len() / 2);
    for i in (0..trimmed.len()).step_by(2) {
        let byte = u8::from_str_radix(&trimmed[i..i + 2], 16)
            .map_err(|_| "Invalid hex character".to_string())?;
        out.push(byte);
    }
    Ok(out)
}

fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn now_epoch_nanos() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_vault_path(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!(
            "dynamic-island-vault-{}-{}.enc",
            name,
            now_epoch_nanos()
        ))
    }

    #[test]
    fn test_vault_setup_unlock_lock_and_wrong_password() {
        let path = temp_vault_path("auth");
        let mgr = VaultManager::with_path(path.clone());

        assert!(!mgr.status().initialized);
        let st = mgr.setup("MasterPass#2026").expect("setup should succeed");
        assert!(st.initialized && st.unlocked);

        mgr.lock();
        assert!(!mgr.status().unlocked);

        assert!(mgr.unlock("WrongPass").is_err());
        let entries = mgr.unlock("MasterPass#2026").expect("correct password unlocks");
        assert!(entries.is_empty());

        let _ = fs::remove_file(&path);
    }

    #[test]
    fn test_vault_crud_and_export_import() {
        let path1 = temp_vault_path("crud1");
        let path2 = temp_vault_path("crud2");
        let mgr1 = VaultManager::with_path(path1.clone());
        mgr1.setup("VaultOneSecret!").unwrap();

        let saved = mgr1
            .save_entry(SaveVaultEntryInput {
                id: None,
                service: "GitHub".to_string(),
                username: "baguse".to_string(),
                password: "S3cure!Password".to_string(),
                url: "https://github.com".to_string(),
                notes: "Work account".to_string(),
                category: "Dev".to_string(),
            })
            .unwrap();
        assert_eq!(mgr1.list_entries().unwrap().len(), 1);

        let exported = mgr1.export_encrypted("ExportKey#99").unwrap();
        assert!(!exported.contains("S3cure!Password"));

        // Import into a second vault with wrong password must fail
        let mgr2 = VaultManager::with_path(path2.clone());
        mgr2.setup("VaultTwoSecret!").unwrap();
        assert!(mgr2.import_encrypted(&exported, "WrongExportKey", true).is_err());

        let imported = mgr2
            .import_encrypted(&exported, "ExportKey#99", true)
            .expect("import with valid master password should succeed");
        assert_eq!(imported.len(), 1);
        assert_eq!(imported[0].service, "GitHub");
        assert_eq!(imported[0].password, "S3cure!Password");

        mgr1.delete_entry(&saved.id).unwrap();
        assert!(mgr1.list_entries().unwrap().is_empty());

        let _ = fs::remove_file(&path1);
        let _ = fs::remove_file(&path2);
    }

    #[test]
    fn test_password_generator_constraints() {
        let pw = generate_strong_password(&PasswordGenOptions {
            length: 20,
            uppercase: true,
            lowercase: true,
            numbers: true,
            symbols: true,
            exclude_ambiguous: true,
        })
        .unwrap();
        assert_eq!(pw.len(), 20);
        assert!(pw.chars().any(|c| c.is_ascii_uppercase()));
        assert!(pw.chars().any(|c| c.is_ascii_lowercase()));
        assert!(pw.chars().any(|c| c.is_ascii_digit()));
        assert!(!pw.chars().any(|c| matches!(c, '0' | 'O' | 'o' | '1' | 'l' | 'I')));
    }
}
