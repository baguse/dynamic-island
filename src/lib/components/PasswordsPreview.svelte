<script lang="ts">
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import IslandHeader from './IslandHeader.svelte';
  import { islandState } from '../state/island.svelte';
  import type { VaultEntry } from '../types';

  const vaultStatus = $derived(islandState.vaultStatus);
  const entries = $derived(islandState.vaultEntries);

  let activeTab = $state<'accounts' | 'generator' | 'backup'>('accounts');
  let masterInput = $state('');
  let confirmMasterInput = $state('');
  let authError = $state('');
  let isAuthBusy = $state(false);

  let searchQuery = $state('');
  let revealedIds = $state<Record<string, boolean>>({});
  let copiedField = $state<string | null>(null);

  // Add / Edit account form
  let showEntryForm = $state(false);
  let editingId = $state<string | undefined>(undefined);
  let formService = $state('');
  let formUsername = $state('');
  let formPassword = $state('');
  let formUrl = $state('');
  let formCategory = $state('General');
  let formNotes = $state('');
  let formError = $state('');

  // Password Generator state
  let genLength = $state(18);
  let genUpper = $state(true);
  let genLower = $state(true);
  let genNumbers = $state(true);
  let genSymbols = $state(true);
  let genNoAmbiguous = $state(false);
  let generatedPassword = $state('');
  let genError = $state('');

  // Export / Import with Master Password
  let exportPassword = $state('');
  let importPassword = $state('');
  let importMerge = $state(true);
  let backupText = $state('');
  let backupFeedback = $state<{ type: 'ok' | 'err'; msg: string } | null>(null);

  onMount(() => {
    islandState.refreshVaultStatus();
    runGenerate();
  });

  const filteredEntries = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.service.toLowerCase().includes(q) ||
        e.username.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.url.toLowerCase().includes(q)
    );
  });

  const passwordStrength = $derived.by(() => {
    const pw = generatedPassword;
    if (!pw) return { label: 'None', pct: 0, color: '#6b7280' };
    let score = 0;
    if (pw.length >= 10) score += 25;
    if (pw.length >= 16) score += 20;
    if (/[A-Z]/.test(pw)) score += 15;
    if (/[a-z]/.test(pw)) score += 15;
    if (/[0-9]/.test(pw)) score += 12;
    if (/[^A-Za-z0-9]/.test(pw)) score += 13;
    if (score >= 85) return { label: 'Very Strong', pct: 100, color: '#10b981' };
    if (score >= 65) return { label: 'Strong', pct: 75, color: '#3b82f6' };
    if (score >= 45) return { label: 'Medium', pct: 50, color: '#f59e0b' };
    return { label: 'Weak', pct: 25, color: '#ef4444' };
  });

  async function handleSetupVault() {
    authError = '';
    if (masterInput.length < 6) {
      authError = 'Master password must be at least 6 characters.';
      return;
    }
    if (masterInput !== confirmMasterInput) {
      authError = 'Master passwords do not match.';
      return;
    }
    isAuthBusy = true;
    try {
      await islandState.setupVault(masterInput);
      masterInput = '';
      confirmMasterInput = '';
    } catch (err) {
      authError = typeof err === 'string' ? err : 'Failed to create vault.';
    } finally {
      isAuthBusy = false;
    }
  }

  async function handleUnlockVault() {
    authError = '';
    if (!masterInput) {
      authError = 'Enter your master password.';
      return;
    }
    isAuthBusy = true;
    try {
      await islandState.unlockVault(masterInput);
      masterInput = '';
    } catch (err) {
      authError = typeof err === 'string' ? err : 'Incorrect master password.';
    } finally {
      isAuthBusy = false;
    }
  }

  async function copySecret(value: string, tag: string) {
    try {
      await invoke('copy_to_clipboard', { text: value });
    } catch {
      await navigator.clipboard?.writeText(value).catch(() => {});
    }
    copiedField = tag;
    setTimeout(() => {
      if (copiedField === tag) copiedField = null;
    }, 1500);
  }

  function openNewEntry() {
    editingId = undefined;
    formService = '';
    formUsername = '';
    formPassword = generatedPassword || '';
    formUrl = '';
    formCategory = 'General';
    formNotes = '';
    formError = '';
    showEntryForm = true;
  }

  function openEditEntry(entry: VaultEntry) {
    editingId = entry.id;
    formService = entry.service;
    formUsername = entry.username;
    formPassword = entry.password;
    formUrl = entry.url;
    formCategory = entry.category || 'General';
    formNotes = entry.notes;
    formError = '';
    showEntryForm = true;
  }

  async function submitEntryForm() {
    formError = '';
    if (!formService.trim()) {
      formError = 'Service / account name is required.';
      return;
    }
    if (!formPassword) {
      formError = 'Password is required.';
      return;
    }
    try {
      await islandState.saveVaultEntry({
        id: editingId,
        service: formService.trim(),
        username: formUsername.trim(),
        password: formPassword,
        url: formUrl.trim(),
        notes: formNotes.trim(),
        category: formCategory.trim() || 'General',
      });
      showEntryForm = false;
    } catch (err) {
      formError = typeof err === 'string' ? err : 'Failed to save entry.';
    }
  }

  async function runGenerate() {
    genError = '';
    try {
      generatedPassword = await islandState.generateVaultPassword({
        length: genLength,
        uppercase: genUpper,
        lowercase: genLower,
        numbers: genNumbers,
        symbols: genSymbols,
        exclude_ambiguous: genNoAmbiguous,
      });
    } catch (err) {
      genError = typeof err === 'string' ? err : 'Failed to generate password.';
    }
  }

  async function handleExport() {
    backupFeedback = null;
    if (exportPassword.length < 4) {
      backupFeedback = { type: 'err', msg: 'Enter an export master password (min 4 chars).' };
      return;
    }
    try {
      const payload = await islandState.exportVaultEncrypted(exportPassword);
      backupText = payload;
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dynamic-island-vault-${new Date().toISOString().slice(0, 10)}.divault`;
      a.click();
      URL.revokeObjectURL(url);
      backupFeedback = { type: 'ok', msg: 'Encrypted .divault backup exported!' };
    } catch (err) {
      backupFeedback = { type: 'err', msg: typeof err === 'string' ? err : 'Export failed.' };
    }
  }

  async function handleImportFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    backupText = await file.text();
  }

  async function handleImport() {
    backupFeedback = null;
    if (!backupText.trim()) {
      backupFeedback = { type: 'err', msg: 'Select a .divault file or paste encrypted backup JSON.' };
      return;
    }
    if (!importPassword) {
      backupFeedback = { type: 'err', msg: 'Enter the backup master password.' };
      return;
    }
    try {
      const imported = await islandState.importVaultEncrypted(backupText, importPassword, importMerge);
      importPassword = '';
      backupFeedback = { type: 'ok', msg: `Imported successfully! Vault now has ${imported.length} account(s).` };
      activeTab = 'accounts';
    } catch (err) {
      backupFeedback = { type: 'err', msg: typeof err === 'string' ? err : 'Import failed.' };
    }
  }
</script>

<div class="vault-wrapper">
  <IslandHeader title="Password Vault">
    {#if vaultStatus.unlocked}
      <button
        type="button"
        class="vault-lock-btn"
        onclick={() => islandState.lockVault()}
        title="Lock vault"
      >
        🔒 Lock
      </button>
    {/if}
  </IslandHeader>

  <div class="vault-tabs" role="tablist">
    <button
      type="button"
      class="vault-tab"
      class:active={activeTab === 'accounts'}
      onclick={() => (activeTab = 'accounts')}
    >
      🔐 Accounts ({vaultStatus.unlocked ? entries.length : 'Locked'})
    </button>
    <button
      type="button"
      class="vault-tab"
      class:active={activeTab === 'generator'}
      onclick={() => (activeTab = 'generator')}
    >
      🎲 Generator
    </button>
    <button
      type="button"
      class="vault-tab"
      class:active={activeTab === 'backup'}
      onclick={() => (activeTab = 'backup')}
    >
      📦 Export / Import
    </button>
  </div>

  {#if activeTab === 'generator'}
    <div class="vault-card">
      <div class="gen-output-row">
        <code class="gen-output-text">{generatedPassword || '...'}</code>
        <button type="button" class="vault-btn-sm" onclick={runGenerate} title="Regenerate">↻</button>
        <button
          type="button"
          class="vault-btn-sm primary"
          onclick={() => copySecret(generatedPassword, 'gen')}
        >
          {copiedField === 'gen' ? '✓ Copied' : 'Copy'}
        </button>
      </div>

      <div class="strength-bar-row">
        <div class="strength-track">
          <div class="strength-fill" style="width: {passwordStrength.pct}%; background: {passwordStrength.color};"></div>
        </div>
        <span class="strength-label" style="color: {passwordStrength.color};">{passwordStrength.label}</span>
      </div>

      <div class="gen-slider-row">
        <span>Length: <strong>{genLength}</strong></span>
        <input type="range" min="6" max="64" bind:value={genLength} oninput={runGenerate} />
      </div>

      <div class="gen-checks-grid">
        <label class="gen-check"><input type="checkbox" bind:checked={genUpper} onchange={runGenerate} /> Uppercase (A-Z)</label>
        <label class="gen-check"><input type="checkbox" bind:checked={genLower} onchange={runGenerate} /> Lowercase (a-z)</label>
        <label class="gen-check"><input type="checkbox" bind:checked={genNumbers} onchange={runGenerate} /> Numbers (0-9)</label>
        <label class="gen-check"><input type="checkbox" bind:checked={genSymbols} onchange={runGenerate} /> Symbols (!@#$)</label>
        <label class="gen-check"><input type="checkbox" bind:checked={genNoAmbiguous} onchange={runGenerate} /> Avoid Ambiguous (0/O/1/l)</label>
      </div>

      {#if genError}
        <p class="vault-error">{genError}</p>
      {/if}

      {#if vaultStatus.unlocked}
        <button
          type="button"
          class="vault-btn-primary"
          onclick={() => {
            openNewEntry();
            formPassword = generatedPassword;
            activeTab = 'accounts';
          }}
        >
          + Save as New Account
        </button>
      {/if}
    </div>
  {:else if !vaultStatus.unlocked}
    <div class="vault-card auth-card">
      <div class="auth-icon">{vaultStatus.initialized ? '🔒' : '🛡️'}</div>
      <h4 class="auth-title">
        {vaultStatus.initialized ? 'Unlock Encrypted Vault' : 'Create Master Password'}
      </h4>
      <p class="auth-sub">
        {vaultStatus.initialized
          ? 'Encrypted with AES-256-GCM + PBKDF2-SHA256.'
          : 'Set a master password (min 6 chars) to encrypt your local password vault.'}
      </p>

      <input
        type="password"
        class="vault-input"
        placeholder="Master password"
        bind:value={masterInput}
        onkeydown={(e) => {
          if (e.key === 'Enter') {
            vaultStatus.initialized ? handleUnlockVault() : handleSetupVault();
          }
        }}
      />
      {#if !vaultStatus.initialized}
        <input
          type="password"
          class="vault-input"
          placeholder="Confirm master password"
          bind:value={confirmMasterInput}
          onkeydown={(e) => {
            if (e.key === 'Enter') handleSetupVault();
          }}
        />
      {/if}

      {#if authError}
        <p class="vault-error">{authError}</p>
      {/if}

      <button
        type="button"
        class="vault-btn-primary"
        disabled={isAuthBusy}
        onclick={() => (vaultStatus.initialized ? handleUnlockVault() : handleSetupVault())}
      >
        {isAuthBusy ? 'Decrypting...' : vaultStatus.initialized ? 'Unlock Vault' : 'Create Vault'}
      </button>
    </div>
  {:else if activeTab === 'accounts'}
    <div class="accounts-toolbar">
      <input
        type="text"
        class="vault-input search-input"
        placeholder="Search accounts, usernames, URLs..."
        bind:value={searchQuery}
      />
      <button type="button" class="vault-btn-primary compact" onclick={openNewEntry}>
        + Add
      </button>
    </div>

    {#if showEntryForm}
      <div class="vault-card entry-form">
        <div class="form-row-2">
          <input type="text" class="vault-input" placeholder="Service * (e.g. GitHub)" bind:value={formService} />
          <input type="text" class="vault-input" placeholder="Category (e.g. Work)" bind:value={formCategory} />
        </div>
        <div class="form-row-2">
          <input type="text" class="vault-input" placeholder="Username / Email" bind:value={formUsername} />
          <input type="text" class="vault-input" placeholder="URL (optional)" bind:value={formUrl} />
        </div>
        <div class="password-input-row">
          <input type="text" class="vault-input" placeholder="Password *" bind:value={formPassword} />
          <button
            type="button"
            class="vault-btn-sm"
            onclick={async () => {
              await runGenerate();
              if (generatedPassword) formPassword = generatedPassword;
            }}
            title="Generate strong password"
          >
            🎲 Generate
          </button>
        </div>
        <input type="text" class="vault-input" placeholder="Notes (optional)" bind:value={formNotes} />
        {#if formError}
          <p class="vault-error">{formError}</p>
        {/if}
        <div class="form-actions">
          <button type="button" class="vault-btn-sm" onclick={() => (showEntryForm = false)}>Cancel</button>
          <button type="button" class="vault-btn-primary compact" onclick={submitEntryForm}>
            {editingId ? 'Save Changes' : 'Save Account'}
          </button>
        </div>
      </div>
    {/if}

    <div class="entries-list">
      {#if filteredEntries.length === 0}
        <p class="vault-empty">
          {entries.length === 0 ? 'No accounts stored yet. Click + Add or use the Generator!' : 'No matching accounts.'}
        </p>
      {:else}
        {#each filteredEntries as entry (entry.id)}
          {@const isShown = !!revealedIds[entry.id]}
          <div class="entry-card">
            <div class="entry-main">
              <div class="entry-head">
                <span class="entry-service">{entry.service}</span>
                <span class="entry-cat">{entry.category}</span>
              </div>
              <span class="entry-user">{entry.username || '(no username)'}</span>
              <span class="entry-pass-preview tabular-nums">
                {isShown ? entry.password : '••••••••••••'}
              </span>
            </div>
            <div class="entry-actions">
              <button
                type="button"
                class="vault-btn-sm"
                onclick={() => copySecret(entry.username, `u-${entry.id}`)}
                title="Copy username"
              >
                {copiedField === `u-${entry.id}` ? '✓' : 'User'}
              </button>
              <button
                type="button"
                class="vault-btn-sm primary"
                onclick={() => copySecret(entry.password, `p-${entry.id}`)}
                title="Copy password"
              >
                {copiedField === `p-${entry.id}` ? '✓' : 'Pass'}
              </button>
              <button
                type="button"
                class="vault-btn-sm"
                onclick={() => (revealedIds = { ...revealedIds, [entry.id]: !isShown })}
                title={isShown ? 'Hide password' : 'Show password'}
              >
                {isShown ? '🙈' : '👁️'}
              </button>
              <button type="button" class="vault-btn-sm" onclick={() => openEditEntry(entry)} title="Edit">✎</button>
              <button
                type="button"
                class="vault-btn-sm danger"
                onclick={() => islandState.deleteVaultEntry(entry.id)}
                title="Delete"
              >×</button>
            </div>
          </div>
        {/each}
      {/if}
    </div>
  {:else}
    <!-- Export / Import with Master Password -->
    <div class="backup-grid">
      <div class="vault-card">
        <span class="section-label">Export Encrypted (.divault)</span>
        <input
          type="password"
          class="vault-input"
          placeholder="Export master password (min 4 chars)"
          bind:value={exportPassword}
        />
        <button type="button" class="vault-btn-primary compact" onclick={handleExport}>
          ⬇ Export Encrypted Backup
        </button>
      </div>

      <div class="vault-card">
        <span class="section-label">Import Encrypted (.divault)</span>
        <div class="import-file-row">
          <label class="vault-btn-sm file-pick-btn">
            Choose .divault File
            <input type="file" accept=".divault,.json,application/json" class="hidden-input" onchange={handleImportFile} />
          </label>
          <label class="gen-check">
            <input type="checkbox" bind:checked={importMerge} /> Merge with existing
          </label>
        </div>
        <textarea
          class="vault-textarea"
          rows="3"
          placeholder="Or paste .divault encrypted JSON here..."
          bind:value={backupText}
        ></textarea>
        <input
          type="password"
          class="vault-input"
          placeholder="Backup master password"
          bind:value={importPassword}
        />
        <button type="button" class="vault-btn-primary compact" onclick={handleImport}>
          ⬆ Decrypt & Import
        </button>
      </div>
    </div>
    {#if backupFeedback}
      <p class={backupFeedback.type === 'ok' ? 'vault-ok' : 'vault-error'}>{backupFeedback.msg}</p>
    {/if}
  {/if}
</div>

<style>
  .vault-wrapper {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 10px;
    box-sizing: border-box;
  }

  .vault-lock-btn {
    padding: 3px 9px;
    border-radius: 9999px;
    border: 1px solid rgba(245, 158, 11, 0.35);
    background: rgba(245, 158, 11, 0.14);
    color: #fbbf24;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
  }

  .vault-tabs {
    display: flex;
    gap: 6px;
  }

  .vault-tab {
    flex: 1;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(255, 255, 255, 0.03);
    color: var(--island-text-secondary, #9ca3af);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }

  .vault-tab.active {
    background: rgba(59, 130, 246, 0.18);
    border-color: rgba(59, 130, 246, 0.45);
    color: #ffffff;
  }

  .vault-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .auth-card {
    align-items: center;
    text-align: center;
    padding: 18px 20px;
  }

  .auth-icon {
    font-size: 26px;
  }

  .auth-title {
    margin: 0;
    font-size: 14px;
    color: #ffffff;
  }

  .auth-sub {
    margin: 0;
    font-size: 11px;
    color: #9ca3af;
  }

  .vault-input,
  .vault-textarea {
    width: 100%;
    padding: 6px 9px;
    border-radius: 7px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(0, 0, 0, 0.3);
    color: #ffffff;
    font-size: 11.5px;
    box-sizing: border-box;
    outline: none;
  }

  .vault-input:focus,
  .vault-textarea:focus {
    border-color: rgba(59, 130, 246, 0.6);
  }

  .vault-btn-primary {
    padding: 7px 14px;
    border: none;
    border-radius: 8px;
    background: #3b82f6;
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
  }

  .vault-btn-primary.compact {
    padding: 6px 11px;
    white-space: nowrap;
  }

  .vault-btn-sm {
    padding: 4px 8px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.06);
    color: #e5e7eb;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }

  .vault-btn-sm.primary {
    background: rgba(59, 130, 246, 0.22);
    border-color: rgba(59, 130, 246, 0.45);
    color: #93c5fd;
  }

  .vault-btn-sm.danger:hover {
    background: rgba(239, 68, 68, 0.25);
    color: #fca5a5;
  }

  .accounts-toolbar {
    display: flex;
    gap: 8px;
  }

  .search-input {
    flex: 1;
  }

  .form-row-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .password-input-row {
    display: flex;
    gap: 6px;
  }

  .form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }

  .entries-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 245px;
    overflow-y: auto;
  }

  .entry-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .entry-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }

  .entry-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .entry-service {
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
  }

  .entry-cat {
    font-size: 9px;
    padding: 1px 5px;
    border-radius: 9999px;
    background: rgba(59, 130, 246, 0.18);
    color: #93c5fd;
  }

  .entry-user {
    font-size: 10.5px;
    color: #9ca3af;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .entry-pass-preview {
    font-size: 10px;
    color: #6b7280;
    font-family: monospace;
  }

  .entry-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .gen-output-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 8px;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .gen-output-text {
    flex: 1;
    font-size: 12.5px;
    color: #93c5fd;
    word-break: break-all;
  }

  .strength-bar-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .strength-track {
    flex: 1;
    height: 5px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.1);
    overflow: hidden;
  }

  .strength-fill {
    height: 100%;
    transition: width 0.2s ease;
  }

  .strength-label {
    font-size: 10px;
    font-weight: 700;
  }

  .gen-slider-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 11px;
    color: #d1d5db;
  }

  .gen-slider-row input {
    flex: 1;
  }

  .gen-checks-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .gen-check {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 10.5px;
    color: #cbd5e1;
    cursor: pointer;
  }

  .backup-grid {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .section-label {
    font-size: 11px;
    font-weight: 700;
    color: #ffffff;
  }

  .import-file-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .file-pick-btn {
    display: inline-block;
  }

  .hidden-input {
    display: none;
  }

  .vault-empty {
    margin: 10px 0;
    font-size: 11px;
    color: #9ca3af;
    text-align: center;
  }

  .vault-error {
    margin: 0;
    font-size: 10.5px;
    color: #f87171;
  }

  .vault-ok {
    margin: 0;
    font-size: 10.5px;
    color: #34d399;
  }
</style>
