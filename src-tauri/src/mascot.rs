use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_IMAGE_BYTES: usize = 2 * 1024 * 1024;
const VALID_STATES: &[&str] = &["sleeping", "music", "typing", "agent", "alert", "petting"];

fn default_fit_mode() -> String {
    "contain".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CustomMascot {
    pub id: String,
    pub name: String,
    pub pixelated: bool,
    #[serde(default = "default_fit_mode")]
    pub fit_mode: String,
    pub default_image: String,
    #[serde(default)]
    pub state_images: HashMap<String, String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SaveCustomMascotInput {
    pub id: Option<String>,
    pub name: String,
    pub pixelated: bool,
    #[serde(default = "default_fit_mode")]
    pub fit_mode: String,
    pub default_image: String,
    #[serde(default)]
    pub state_images: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredMascotRecord {
    id: String,
    name: String,
    pixelated: bool,
    #[serde(default = "default_fit_mode")]
    fit_mode: String,
    default_file: String,
    #[serde(default)]
    state_files: HashMap<String, String>,
}

fn get_mascots_dir() -> PathBuf {
    crate::settings::get_config_dir().join("mascots")
}

fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let mut cleaned = Vec::with_capacity(input.len());
    for b in input.bytes() {
        if !b.is_ascii_whitespace() {
            cleaned.push(b);
        }
    }
    if cleaned.is_empty() || cleaned.len() % 4 != 0 {
        return Err("Invalid base64 image payload".to_string());
    }

    let val = |b: u8| -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    };

    let mut out = Vec::with_capacity((cleaned.len() / 4) * 3);
    for chunk in cleaned.chunks_exact(4) {
        let a = val(chunk[0]).ok_or_else(|| "Invalid base64 character".to_string())?;
        let b = val(chunk[1]).ok_or_else(|| "Invalid base64 character".to_string())?;
        let c = if chunk[2] == b'=' {
            None
        } else {
            Some(val(chunk[2]).ok_or_else(|| "Invalid base64 character".to_string())?)
        };
        let d = if chunk[3] == b'=' {
            None
        } else {
            Some(val(chunk[3]).ok_or_else(|| "Invalid base64 character".to_string())?)
        };

        out.push((a << 2) | (b >> 4));
        if let Some(c_val) = c {
            out.push((b << 4) | (c_val >> 2));
            if let Some(d_val) = d {
                out.push((c_val << 6) | d_val);
            }
        } else if d.is_some() {
            return Err("Invalid base64 padding".to_string());
        }
    }
    Ok(out)
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}

fn detect_valid_image(bytes: &[u8], declared_mime: &str) -> Result<(&'static str, &'static str), String> {
    if bytes.is_empty() {
        return Err("Image file is empty".to_string());
    }
    if bytes.len() > MAX_IMAGE_BYTES {
        return Err("Image exceeds 2 MB size limit".to_string());
    }
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Ok(("image/png", "png"));
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Ok(("image/gif", "gif"));
    }
    if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        return Ok(("image/webp", "webp"));
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Ok(("image/jpeg", "jpg"));
    }
    if declared_mime == "image/svg+xml" {
        if let Ok(text) = std::str::from_utf8(bytes) {
            let trimmed = text.trim_start_matches('\u{feff}').trim();
            if trimmed.contains("<svg") && trimmed.contains("</svg>") {
                return Ok(("image/svg+xml", "svg"));
            }
        }
    }
    Err("Unsupported or invalid image file (use PNG, GIF, WebP, SVG, or JPEG)".to_string())
}

fn parse_and_validate_data_uri(uri: &str) -> Result<(&'static str, &'static str, Vec<u8>), String> {
    let trimmed = uri.trim();
    let rest = trimmed
        .strip_prefix("data:")
        .ok_or_else(|| "Expected data URI for mascot image".to_string())?;
    let (header, b64) = rest
        .split_once(',')
        .ok_or_else(|| "Malformed data URI".to_string())?;
    let declared_mime = header.split(';').next().unwrap_or("");
    if !header.ends_with(";base64") {
        return Err("Mascot image must be base64 encoded".to_string());
    }
    let bytes = decode_base64(b64)?;
    let (mime, ext) = detect_valid_image(&bytes, declared_mime)?;
    Ok((mime, ext, bytes))
}

fn sanitize_id(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(40)
        .collect();
    if cleaned.is_empty() {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        format!("mascot-{}", ts)
    } else {
        cleaned
    }
}

fn mime_from_filename(name: &str) -> &'static str {
    if name.ends_with(".gif") {
        "image/gif"
    } else if name.ends_with(".webp") {
        "image/webp"
    } else if name.ends_with(".jpg") || name.ends_with(".jpeg") {
        "image/jpeg"
    } else if name.ends_with(".svg") {
        "image/svg+xml"
    } else {
        "image/png"
    }
}

fn read_records(mascots_dir: &Path) -> Vec<StoredMascotRecord> {
    let index_path = mascots_dir.join("index.json");
    if let Ok(content) = fs::read_to_string(index_path) {
        if let Ok(records) = serde_json::from_str::<Vec<StoredMascotRecord>>(&content) {
            return records;
        }
    }
    Vec::new()
}

fn write_records(mascots_dir: &Path, records: &[StoredMascotRecord]) -> Result<(), String> {
    fs::create_dir_all(mascots_dir).map_err(|e| format!("Failed to create mascots dir: {}", e))?;
    let json = serde_json::to_string_pretty(records)
        .map_err(|e| format!("Failed to serialize mascots index: {}", e))?;
    fs::write(mascots_dir.join("index.json"), json)
        .map_err(|e| format!("Failed to write mascots index: {}", e))
}

fn load_data_uri(sprite_dir: &Path, file_name: &str) -> Option<String> {
    let bytes = fs::read(sprite_dir.join(file_name)).ok()?;
    let mime = mime_from_filename(file_name);
    Some(format!("data:{};base64,{}", mime, encode_base64(&bytes)))
}

fn list_custom_mascots_in_dir(mascots_dir: &Path) -> Result<Vec<CustomMascot>, String> {
    let records = read_records(mascots_dir);
    let mut result = Vec::with_capacity(records.len());
    for rec in records {
        let sprite_dir = mascots_dir.join(&rec.id);
        let Some(default_image) = load_data_uri(&sprite_dir, &rec.default_file) else {
            continue;
        };
        let mut state_images = HashMap::new();
        for (state, file_name) in rec.state_files {
            if VALID_STATES.contains(&state.as_str()) {
                if let Some(uri) = load_data_uri(&sprite_dir, &file_name) {
                    state_images.insert(state, uri);
                }
            }
        }
        result.push(CustomMascot {
            id: rec.id,
            name: rec.name,
            pixelated: rec.pixelated,
            fit_mode: if rec.fit_mode == "cover" {
                "cover".to_string()
            } else {
                "contain".to_string()
            },
            default_image,
            state_images,
        });
    }
    Ok(result)
}

fn save_custom_mascot_in_dir(
    mascots_dir: &Path,
    input: SaveCustomMascotInput,
) -> Result<CustomMascot, String> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err("Mascot name cannot be empty".to_string());
    }

    let id = match input.id {
        Some(existing) if !existing.trim().is_empty() => sanitize_id(existing.trim()),
        _ => sanitize_id(""),
    };

    let (def_mime, def_ext, def_bytes) = parse_and_validate_data_uri(&input.default_image)?;

    let mut validated_states: HashMap<String, (&'static str, &'static str, Vec<u8>)> = HashMap::new();
    for (state, uri) in &input.state_images {
        if !VALID_STATES.contains(&state.as_str()) {
            return Err(format!("Invalid mascot state '{}'", state));
        }
        if !uri.trim().is_empty() {
            validated_states.insert(state.clone(), parse_and_validate_data_uri(uri)?);
        }
    }

    let sprite_dir = mascots_dir.join(&id);
    if sprite_dir.exists() {
        let _ = fs::remove_dir_all(&sprite_dir);
    }
    fs::create_dir_all(&sprite_dir).map_err(|e| format!("Failed to create sprite dir: {}", e))?;

    let default_file = format!("default.{}", def_ext);
    fs::write(sprite_dir.join(&default_file), &def_bytes)
        .map_err(|e| format!("Failed to write default mascot image: {}", e))?;
    let default_image = format!("data:{};base64,{}", def_mime, encode_base64(&def_bytes));

    let mut state_files = HashMap::new();
    let mut state_images = HashMap::new();
    for (state, (mime, ext, bytes)) in validated_states {
        let fname = format!("{}.{}", state, ext);
        fs::write(sprite_dir.join(&fname), &bytes)
            .map_err(|e| format!("Failed to write {} sprite: {}", state, e))?;
        state_files.insert(state.clone(), fname);
        state_images.insert(state, format!("data:{};base64,{}", mime, encode_base64(&bytes)));
    }

    let fit_mode = if input.fit_mode == "cover" {
        "cover".to_string()
    } else {
        "contain".to_string()
    };

    let mut records = read_records(mascots_dir);
    let new_rec = StoredMascotRecord {
        id: id.clone(),
        name: name.clone(),
        pixelated: input.pixelated,
        fit_mode: fit_mode.clone(),
        default_file,
        state_files,
    };

    if let Some(pos) = records.iter().position(|r| r.id == id) {
        records[pos] = new_rec;
    } else {
        records.push(new_rec);
    }
    write_records(mascots_dir, &records)?;

    Ok(CustomMascot {
        id,
        name,
        pixelated: input.pixelated,
        fit_mode,
        default_image,
        state_images,
    })
}

fn delete_custom_mascot_in_dir(mascots_dir: &Path, id: &str) -> Result<(), String> {
    let clean_id = sanitize_id(id);
    let mut records = read_records(mascots_dir);
    records.retain(|r| r.id != clean_id);
    write_records(mascots_dir, &records)?;

    let sprite_dir = mascots_dir.join(&clean_id);
    if sprite_dir.exists() {
        let _ = fs::remove_dir_all(sprite_dir);
    }
    Ok(())
}

#[tauri::command]
pub fn list_custom_mascots() -> Result<Vec<CustomMascot>, String> {
    list_custom_mascots_in_dir(&get_mascots_dir())
}

#[tauri::command]
pub fn save_custom_mascot(input: SaveCustomMascotInput) -> Result<CustomMascot, String> {
    save_custom_mascot_in_dir(&get_mascots_dir(), input)
}

#[tauri::command]
pub fn delete_custom_mascot(id: String) -> Result<(), String> {
    delete_custom_mascot_in_dir(&get_mascots_dir(), &id)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG_1X1: &[u8] = &[
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44,
        0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1F,
        0x15, 0xC4, 0x89, 0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00,
        0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
        0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
    ];

    fn png_data_uri() -> String {
        format!("data:image/png;base64,{}", encode_base64(PNG_1X1))
    }

    fn svg_data_uri() -> String {
        let svg = b"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"8\" height=\"8\"></svg>";
        format!("data:image/svg+xml;base64,{}", encode_base64(svg))
    }

    #[test]
    fn test_rejects_invalid_image_payload() {
        let bad = format!("data:image/png;base64,{}", encode_base64(b"not-a-png"));
        assert!(parse_and_validate_data_uri(&bad).is_err());
        assert!(parse_and_validate_data_uri("not-a-data-uri").is_err());
    }

    #[test]
    fn test_save_list_update_delete_per_state_mascots() {
        let tmp = std::env::temp_dir().join(format!(
            "dynamic-island-mascot-test-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));

        let mut states = HashMap::new();
        states.insert("music".to_string(), svg_data_uri());
        states.insert("agent".to_string(), png_data_uri());

        let saved = save_custom_mascot_in_dir(
            &tmp,
            SaveCustomMascotInput {
                id: Some("my_pet".to_string()),
                name: "My Pet".to_string(),
                pixelated: true,
                fit_mode: "cover".to_string(),
                default_image: png_data_uri(),
                state_images: states,
            },
        )
        .expect("should save custom mascot");

        assert_eq!(saved.id, "my_pet");
        assert_eq!(saved.fit_mode, "cover");
        assert_eq!(saved.state_images.len(), 2);

        let listed = list_custom_mascots_in_dir(&tmp).expect("should list");
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].name, "My Pet");
        assert_eq!(listed[0].fit_mode, "cover");
        assert!(listed[0].state_images.contains_key("music"));
        assert!(listed[0].state_images.contains_key("agent"));

        // Update existing mascot
        let updated = save_custom_mascot_in_dir(
            &tmp,
            SaveCustomMascotInput {
                id: Some("my_pet".to_string()),
                name: "My Pet v2".to_string(),
                pixelated: false,
                fit_mode: "contain".to_string(),
                default_image: svg_data_uri(),
                state_images: HashMap::new(),
            },
        )
        .expect("should update custom mascot");
        assert_eq!(updated.name, "My Pet v2");
        assert!(updated.state_images.is_empty());

        delete_custom_mascot_in_dir(&tmp, "my_pet").expect("should delete");
        let after_delete = list_custom_mascots_in_dir(&tmp).expect("should list after delete");
        assert!(after_delete.is_empty());

        let _ = fs::remove_dir_all(&tmp);
    }
}
