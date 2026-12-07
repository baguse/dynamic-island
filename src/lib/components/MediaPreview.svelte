<script lang="ts">
  import IslandHeader from './IslandHeader.svelte';
  import MediaCompanion from './MediaCompanion.svelte';
  import AudioEqualizer from './AudioEqualizer.svelte';
  import { islandState } from '../state/island.svelte';
  import type { LyricsSearchCandidate } from '../types';

  const media = $derived(islandState.currentMedia);
  const artUrl = $derived(islandState.resolvedArtUrl);
  let artLoadFailed = $state(false);
  $effect(() => {
    void artUrl;
    artLoadFailed = false;
  });
  const showCompanion = $derived(islandState.settings.show_media_companion ?? true);
  const showLyrics = $derived(islandState.settings.show_lyrics_in_media ?? true);
  const lyrics = $derived(islandState.currentLyrics);
  const isLyricsLoading = $derived(islandState.isLyricsLoading);
  const activeLyricIdx = $derived(islandState.activeLyricIndex);

  let lyricsContainer = $state<HTMLElement | null>(null);
  let showLyricSearch = $state(false);
  let searchQuery = $state('');
  let searchResults = $state<LyricsSearchCandidate[]>([]);
  let isSearching = $state(false);
  let searchError = $state('');

  function toggleLyricSearch(e?: MouseEvent) {
    e?.stopPropagation();
    showLyricSearch = !showLyricSearch;
    if (showLyricSearch) {
      const m = islandState.currentMedia;
      searchQuery = m
        ? `${m.artist && m.artist !== 'Unknown Artist' ? m.artist + ' ' : ''}${m.title}`.trim()
        : '';
      searchError = '';
      if (searchQuery && searchResults.length === 0) {
        runLyricSearch();
      }
    }
  }

  async function runLyricSearch(e?: Event) {
    e?.preventDefault();
    e?.stopPropagation();
    const q = searchQuery.trim();
    if (!q) return;
    isSearching = true;
    searchError = '';
    try {
      searchResults = await islandState.searchLyrics(q);
      if (searchResults.length === 0) {
        searchError = 'No matching lyrics found.';
      }
    } catch {
      searchError = 'Failed to search lyrics.';
    } finally {
      isSearching = false;
    }
  }

  async function pickSearchCandidate(cand: LyricsSearchCandidate, e: MouseEvent) {
    e.stopPropagation();
    await islandState.selectManualLyrics(cand);
    showLyricSearch = false;
    searchResults = [];
  }

  $effect(() => {
    const idx = activeLyricIdx;
    if (!lyricsContainer || idx < 0) return;
    const el = lyricsContainer.querySelector(`[data-lyric-idx="${idx}"]`) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  function formatTime(ms: number | null | undefined): string {
    if (!ms || ms <= 0) return '0:00';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  const effectiveLengthMs = $derived(
    media?.length_ms && media.length_ms > 0 ? media.length_ms : null
  );

  const effectivePositionMs = $derived(
    islandState.isPlaying && islandState.interpolatedMediaMs > 0
      ? islandState.interpolatedMediaMs
      : (media?.position_ms ?? 0)
  );

  const progressPercent = $derived(() => {
    if (!effectivePositionMs || !effectiveLengthMs || effectiveLengthMs <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (effectivePositionMs / effectiveLengthMs) * 100));
  });

  function handlePlayPause(e: MouseEvent) {
    e.stopPropagation();
    islandState.togglePlayPause();
  }

  function handleNext(e: MouseEvent) {
    e.stopPropagation();
    islandState.nextTrack();
  }

  function handlePrevious(e: MouseEvent) {
    e.stopPropagation();
    islandState.previousTrack();
  }

  function handleProgressSeek(e: MouseEvent) {
    e.stopPropagation();
    if (!effectiveLengthMs || effectiveLengthMs <= 0) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    islandState.seekMedia(ratio * effectiveLengthMs);
  }

  function handleBack(e: MouseEvent) {
    e.stopPropagation();
    islandState.openOverview();
  }
</script>

<div class="media-preview-wrapper">
  <IslandHeader title={media?.player_name ? `${media.player_name}` : 'Now Playing'}>
    <button
      type="button"
      class="companion-toggle-btn"
      class:active={showLyrics}
      onclick={() => islandState.updateSettings({ show_lyrics_in_media: !showLyrics })}
      title={showLyrics ? 'Hide Synced Lyrics' : 'Show Synced Lyrics'}
    >
      {showLyrics ? 'Lyrics: ON' : 'Lyrics: OFF'}
    </button>
    <button
      type="button"
      class="companion-toggle-btn"
      class:active={showCompanion}
      onclick={() => islandState.updateSettings({ show_media_companion: !showCompanion })}
      title={showCompanion ? 'Hide Visual Companion' : 'Show Visual Companion'}
    >
      {showCompanion ? 'Visualizer: ON' : 'Visualizer: OFF'}
    </button>
  </IslandHeader>

  {#if media}
    <div class="track-row">
      <div class="artwork-container">
        {#if artUrl && !artLoadFailed}
          <img
            src={artUrl}
            alt="Album Art"
            class="artwork-img"
            onerror={() => {
              artLoadFailed = true;
            }}
          />
        {/if}
        <div class="artwork-fallback" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 18V5l12-2v13"></path>
            <circle cx="6" cy="18" r="3"></circle>
            <circle cx="18" cy="16" r="3"></circle>
          </svg>
        </div>
      </div>

      <div class="track-info">
        <div class="track-title-row">
          <h4 class="track-title" title={media.title}>{media.title}</h4>
          <AudioEqualizer size="sm" isPlaying={islandState.isPlaying} />
        </div>
        <p class="track-artist" title={media.artist}>{media.artist}</p>
        {#if media.album}
          <p class="track-album" title={media.album}>{media.album}</p>
        {/if}
      </div>
    </div>

    <!-- Progress bar -->
    {#if effectiveLengthMs}
      <div class="progress-section">
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          class="progress-bar-bg seekable"
          role="slider"
          tabindex="0"
          aria-label="Seek track position"
          aria-valuemin={0}
          aria-valuemax={effectiveLengthMs}
          aria-valuenow={effectivePositionMs}
          onclick={handleProgressSeek}
          title="Click to seek"
        >
          <div class="progress-bar-fill" style="width: {progressPercent()}%;"></div>
        </div>
        <div class="time-row">
          <span>{formatTime(effectivePositionMs)}</span>
          <span>{formatTime(effectiveLengthMs)}</span>
        </div>
      </div>
    {/if}

    <!-- Playback controls -->
    <div class="controls-row">
      <button
        type="button"
        class="ctrl-btn"
        onclick={handlePrevious}
        aria-label="Previous track"
        title="Previous Track"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <polygon points="19 20 9 12 19 4 19 20"></polygon>
          <line x1="5" y1="19" x2="5" y2="5" stroke="currentColor" stroke-width="2" stroke-linecap="round"></line>
        </svg>
      </button>

      <button
        type="button"
        class="ctrl-btn play-btn"
        onclick={handlePlayPause}
        aria-label={islandState.isPlaying ? 'Pause' : 'Play'}
        title={islandState.isPlaying ? 'Pause' : 'Play'}
      >
        {#if islandState.isPlaying}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="4" width="4" height="16" rx="1"></rect>
            <rect x="14" y="4" width="4" height="16" rx="1"></rect>
          </svg>
        {:else}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21 5 3"></polygon>
          </svg>
        {/if}
      </button>

      <button
        type="button"
        class="ctrl-btn"
        onclick={handleNext}
        aria-label="Next track"
        title="Next Track"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <polygon points="5 4 15 12 5 20 5 4"></polygon>
          <line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2" stroke-linecap="round"></line>
        </svg>
      </button>
    </div>

    <!-- Inline Output Volume Control -->
    <div class="volume-row">
      <button
        type="button"
        class="volume-mute-btn"
        class:muted={islandState.audio?.output_muted}
        onclick={() => islandState.toggleOutputMute()}
        aria-label={islandState.audio?.output_muted ? 'Unmute audio' : 'Mute audio'}
        title={islandState.audio?.output_muted ? 'Unmute' : 'Mute'}
      >
        {#if islandState.audio?.output_muted || (islandState.audio?.output_volume ?? 50) === 0}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <line x1="23" y1="9" x2="17" y2="15"></line>
            <line x1="17" y1="9" x2="23" y2="15"></line>
          </svg>
        {:else}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
            {#if (islandState.audio?.output_volume ?? 50) >= 50}
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
            {/if}
          </svg>
        {/if}
      </button>
      <input
        type="range"
        class="volume-slider"
        min="0"
        max="100"
        value={islandState.audio?.output_volume ?? 50}
        oninput={(e) => islandState.setOutputVolume(Number((e.currentTarget as HTMLInputElement).value))}
        aria-label="Output volume"
      />
      <span class="volume-pct">
        {islandState.audio?.output_muted ? 'Muted' : `${islandState.audio?.output_volume ?? 50}%`}
      </span>
    </div>
  {:else}
    <!-- No Active Player State -->
    <div class="empty-media">
      <div class="empty-icon" aria-hidden="true">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 18V5l12-2v13"></path>
          <circle cx="6" cy="18" r="3"></circle>
          <circle cx="18" cy="16" r="3"></circle>
        </svg>
      </div>
      <p class="empty-title">No Media Active</p>
      <p class="empty-desc">
        Start playback in Spotify, VLC, or a browser to control it from the Island.
      </p>
      {#if !showCompanion}
        <button
          type="button"
          class="btn-back-overview"
          onclick={handleBack}
        >
          Back to Overview
        </button>
      {/if}
    </div>
  {/if}

  {#if media && showLyrics}
    <div class="lyrics-section" bind:this={lyricsContainer}>
      <div class="lyrics-toolbar">
        {#if !showLyricSearch && lyrics?.synced}
          <button
            type="button"
            class="lyrics-tool-btn"
            onclick={(e) => { e.stopPropagation(); islandState.adjustLyricsOffset(-500); }}
            title="Delay lyrics by 0.5s (-0.5s)"
          >
            -0.5s
          </button>
          {#if islandState.lyricsOffsetMs !== 0}
            <button
              type="button"
              class="lyrics-tool-btn offset-badge tabular-nums"
              onclick={(e) => { e.stopPropagation(); islandState.resetLyricsOffset(); }}
              title="Click to reset lyric sync offset"
            >
              {islandState.lyricsOffsetMs > 0 ? '+' : ''}{(islandState.lyricsOffsetMs / 1000).toFixed(1)}s
            </button>
          {/if}
          <button
            type="button"
            class="lyrics-tool-btn"
            onclick={(e) => { e.stopPropagation(); islandState.adjustLyricsOffset(500); }}
            title="Advance lyrics by 0.5s (+0.5s)"
          >
            +0.5s
          </button>
        {/if}
        <button
          type="button"
          class="lyrics-search-toggle"
          class:active={showLyricSearch}
          onclick={toggleLyricSearch}
          title={showLyricSearch ? 'Close lyrics search' : 'Search lyrics manually'}
          aria-label="Search lyrics manually"
        >
          {showLyricSearch ? '✕' : '🔍'}
        </button>
      </div>

      {#if showLyricSearch}
        <form class="lyrics-search-form" onsubmit={runLyricSearch}>
          <input
            type="text"
            class="lyrics-search-input"
            bind:value={searchQuery}
            placeholder="Song title or artist..."
            onclick={(e) => e.stopPropagation()}
          />
          <button type="submit" class="lyrics-search-btn" disabled={isSearching}>
            {isSearching ? '...' : 'Search'}
          </button>
        </form>

        {#if searchError}
          <div class="lyrics-status">{searchError}</div>
        {:else if searchResults.length > 0}
          <div class="lyrics-results-list">
            {#each searchResults as cand (cand.id)}
              <button
                type="button"
                class="lyrics-result-item"
                onclick={(e) => pickSearchCandidate(cand, e)}
              >
                <div class="result-meta">
                  <span class="result-title">{cand.track_name}</span>
                  <span class="result-artist">
                    {cand.artist_name}{cand.duration_sec ? ` • ${Math.floor(cand.duration_sec / 60)}:${String(cand.duration_sec % 60).padStart(2, '0')}` : ''}
                  </span>
                </div>
                <span class="result-badge" class:synced={cand.lyrics.synced}>
                  {cand.lyrics.synced ? 'SYNCED' : cand.lyrics.instrumental ? 'INST' : 'PLAIN'}
                </span>
              </button>
            {/each}
          </div>
        {/if}
      {:else if isLyricsLoading}
        <div class="lyrics-status">Searching synced lyrics...</div>
      {:else if lyrics?.instrumental}
        <div class="lyrics-status">♪ Instrumental Track ♪</div>
      {:else if lyrics?.synced && lyrics.lines.length > 0}
        <div class="lyrics-lines">
          {#each lyrics.lines as line, idx (idx)}
            <button
              type="button"
              class="lyric-line lyric-line-btn"
              class:active={idx === activeLyricIdx}
              class:past={activeLyricIdx >= 0 && idx < activeLyricIdx}
              data-lyric-idx={idx}
              onclick={(e) => { e.stopPropagation(); islandState.seekMedia(line.time_ms); }}
              title="Jump to {formatTime(line.time_ms)}"
            >
              {line.text}
            </button>
          {/each}
        </div>
      {:else if lyrics?.plain_lyrics}
        <div class="lyrics-plain">{lyrics.plain_lyrics}</div>
      {:else}
        <div class="lyrics-status">
          <span>No lyrics found for this track</span>
          <button type="button" class="lyrics-manual-link" onclick={toggleLyricSearch}>
            Search manually
          </button>
        </div>
      {/if}
    </div>
  {/if}

  {#if showCompanion}
    <MediaCompanion />
  {/if}
</div>

<style>
  .companion-toggle-btn {
    height: 22px;
    padding: 0 8px;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 6px;
    font-size: 10px;
    font-weight: 600;
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .companion-toggle-btn.active {
    background: rgba(59, 130, 246, 0.2);
    border-color: rgba(59, 130, 246, 0.4);
    color: #93c5fd;
  }

  .companion-toggle-btn:hover {
    color: #ffffff;
    border-color: rgba(255, 255, 255, 0.25);
  }
  .media-preview-wrapper {
    width: 100%;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
  }

  .track-row {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 12px;
  }

  .artwork-container {
    width: 52px;
    height: 52px;
    border-radius: 10px;
    position: relative;
    overflow: hidden;
    flex-shrink: 0;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
    background: linear-gradient(135deg, #1e293b, #0f172a);
  }

  .artwork-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    position: absolute;
    top: 0;
    left: 0;
    z-index: 2;
  }

  .artwork-fallback {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #64748b;
    z-index: 1;
  }

  .track-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow: hidden;
  }

  .track-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    overflow: hidden;
  }

  .track-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--island-text-primary, #ffffff);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .track-artist {
    margin: 0;
    font-size: 12px;
    color: var(--island-text-secondary, #9ca3af);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .track-album {
    margin: 0;
    font-size: 11px;
    color: var(--island-text-muted, #6b7280);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .progress-section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 10px;
  }

  .progress-bar-bg {
    width: 100%;
    height: 4px;
    background: rgba(255, 255, 255, 0.12);
    border-radius: 2px;
    overflow: hidden;
  }

  .progress-bar-fill {
    height: 100%;
    background: #3b82f6;
    border-radius: 2px;
    transition: width 0.3s ease;
  }

  .time-row {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: var(--island-text-muted, #6b7280);
    font-variant-numeric: tabular-nums;
  }

  .controls-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding-top: 2px;
  }

  .ctrl-btn {
    background: none;
    border: none;
    color: var(--island-text-primary, #ffffff);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    transition: background 0.15s ease, transform 0.1s ease, color 0.15s ease;
  }

  .ctrl-btn:hover {
    background: rgba(255, 255, 255, 0.12);
  }

  .ctrl-btn:active {
    transform: scale(0.92);
  }

  .ctrl-btn.play-btn {
    background: #ffffff;
    color: #000000;
    width: 42px;
    height: 42px;
  }

  .ctrl-btn.play-btn:hover {
    background: #e2e8f0;
    transform: scale(1.05);
  }

  .ctrl-btn.play-btn:active {
    transform: scale(0.95);
  }

  /* Empty state */
  .empty-media {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: 10px 0 4px 0;
  }

  .empty-icon {
    color: #64748b;
    margin-bottom: 8px;
  }

  .empty-title {
    margin: 0 0 4px 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--island-text-primary, #ffffff);
  }

  .empty-desc {
    margin: 0 0 12px 0;
    font-size: 11px;
    color: var(--island-text-secondary, #9ca3af);
    max-width: 280px;
    line-height: 1.3;
  }

  .btn-back-overview {
    padding: 6px 14px;
    font-size: 11px;
    font-weight: 500;
    border-radius: 6px;
    border: none;
    background: rgba(255, 255, 255, 0.08);
    color: var(--island-text-primary, #ffffff);
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .btn-back-overview:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  /* Stacked Synced Lyrics Panel */
  .lyrics-section {
    position: relative;
    margin-top: 10px;
    padding: 10px 12px;
    max-height: 128px;
    overflow-y: auto;
    border-radius: 10px;
    background: var(--island-card-bg, rgba(255, 255, 255, 0.04));
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    text-align: center;
    contain: layout style paint;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.14) transparent;
  }

  .lyrics-toolbar {
    position: sticky;
    top: 0;
    float: right;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .lyrics-tool-btn {
    height: 20px;
    padding: 0 5px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.06);
    color: var(--island-text-muted, #6b7280);
    font-size: 9px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .lyrics-tool-btn:hover {
    background: rgba(255, 255, 255, 0.14);
    color: var(--island-text-primary, #ffffff);
  }

  .lyrics-tool-btn.offset-badge {
    background: rgba(59, 130, 246, 0.2);
    border-color: rgba(59, 130, 246, 0.35);
    color: #93c5fd;
  }

  .lyrics-search-toggle {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.06);
    color: var(--island-text-secondary, #9ca3af);
    font-size: 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .lyrics-search-toggle:hover,
  .lyrics-search-toggle.active {
    background: rgba(59, 130, 246, 0.22);
    border-color: rgba(59, 130, 246, 0.4);
    color: #93c5fd;
  }

  .lyrics-search-form {
    display: flex;
    gap: 6px;
    margin-bottom: 8px;
    padding-right: 28px;
  }

  .lyrics-search-input {
    flex: 1;
    min-width: 0;
    height: 24px;
    padding: 0 8px;
    border-radius: 6px;
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.14));
    background: rgba(0, 0, 0, 0.35);
    color: var(--island-text-primary, #ffffff);
    font-size: 11px;
    outline: none;
  }

  .lyrics-search-input:focus {
    border-color: var(--island-accent, #3b82f6);
  }

  .lyrics-search-btn {
    height: 24px;
    padding: 0 10px;
    border-radius: 6px;
    background: rgba(59, 130, 246, 0.25);
    border: 1px solid rgba(59, 130, 246, 0.45);
    color: #93c5fd;
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
  }

  .lyrics-search-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .lyrics-results-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    text-align: left;
  }

  .lyrics-result-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 8px;
    border-radius: 7px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.07);
    cursor: pointer;
    text-align: left;
    transition: background 0.14s ease, border-color 0.14s ease;
  }

  .lyrics-result-item:hover {
    background: rgba(59, 130, 246, 0.16);
    border-color: rgba(59, 130, 246, 0.35);
  }

  .result-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  .result-title {
    font-size: 11px;
    font-weight: 600;
    color: var(--island-text-primary, #ffffff);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .result-artist {
    font-size: 9.5px;
    color: var(--island-text-muted, #6b7280);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .result-badge {
    font-size: 8.5px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.1);
    color: var(--island-text-secondary, #9ca3af);
    flex-shrink: 0;
  }

  .result-badge.synced {
    background: rgba(16, 185, 129, 0.22);
    color: #34d399;
  }

  .lyrics-manual-link {
    margin-left: 6px;
    color: #60a5fa;
    font-size: 10.5px;
    font-weight: 600;
    text-decoration: underline;
    cursor: pointer;
  }

  .lyrics-section::-webkit-scrollbar {
    width: 3px;
  }

  .lyrics-section::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.15);
    border-radius: 3px;
  }

  .lyrics-lines {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 4px 0;
  }

  .lyric-line {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.35;
    color: var(--island-text-muted, #6b7280);
    transition: color 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
    opacity: 0.72;
  }

  .lyric-line.past {
    opacity: 0.45;
  }

  .lyric-line.active {
    color: var(--island-text-primary, #ffffff);
    font-size: 12.5px;
    font-weight: 700;
    opacity: 1;
    text-shadow: 0 0 10px rgba(59, 130, 246, 0.4);
  }

  .lyrics-plain {
    font-size: 11px;
    line-height: 1.45;
    color: var(--island-text-secondary, #9ca3af);
    white-space: pre-wrap;
    text-align: left;
  }

  .lyrics-status {
    font-size: 11px;
    color: var(--island-text-muted, #6b7280);
    padding: 8px 0;
    font-style: italic;
  }

  .volume-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    padding: 5px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.07);
  }

  .volume-mute-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 0.15s ease, color 0.15s ease;
  }

  .volume-mute-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
  }

  .volume-mute-btn.muted {
    color: #f87171;
  }

  .volume-slider {
    flex: 1;
    height: 4px;
    -webkit-appearance: none;
    appearance: none;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    outline: none;
    cursor: pointer;
  }

  .volume-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #60a5fa;
    border: 2px solid #ffffff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    cursor: pointer;
  }

  .volume-pct {
    min-width: 36px;
    text-align: right;
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    color: var(--island-text-secondary, #9ca3af);
  }
  .progress-bar-bg.seekable {
    cursor: pointer;
    transition: height 0.12s ease;
  }

  .progress-bar-bg.seekable:hover {
    height: 6px;
  }

  .lyric-line-btn {
    display: block;
    width: 100%;
    text-align: left;
    background: transparent;
    border: none;
    padding: 2px 4px;
    border-radius: 5px;
    cursor: pointer;
  }

  .lyric-line-btn:hover {
    background: rgba(255, 255, 255, 0.06);
    opacity: 1;
  }
</style>
