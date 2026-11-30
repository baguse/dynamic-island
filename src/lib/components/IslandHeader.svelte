<script lang="ts">
  import { islandState } from '../state/island.svelte';

  interface Props {
    title?: string;
    showBack?: boolean;
    showCollapse?: boolean;
    children?: import('svelte').Snippet;
  }

  let {
    title = 'Dynamic Island',
    showBack = false,
    showCollapse = false,
    children,
  }: Props = $props();

  function handleCollapse(e: MouseEvent) {
    e.stopPropagation();
    islandState.collapse();
  }

  function handleBack(e: MouseEvent) {
    e.stopPropagation();
    islandState.openOverview();
  }

  function handleSettings(e: MouseEvent) {
    e.stopPropagation();
    islandState.openSettings();
  }
</script>

<header class="island-header">
  <div class="header-left">
    {#if showBack}
      <button
        type="button"
        class="icon-btn back-btn"
        onclick={handleBack}
        title="Back to Overview"
        aria-label="Back to overview panel"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
      </button>
    {/if}
    <span class="status-indicator-dot" class:media-dot={islandState.mode === 'media'} aria-hidden="true"></span>
    <span class="header-title">{title}</span>
  </div>

  <div class="header-right">
    {#if children}
      {@render children()}
    {/if}
    {#if showCollapse}
      <button
        type="button"
        class="icon-btn collapse-btn"
        onclick={handleCollapse}
        title="Collapse Island"
        aria-label="Collapse island to compact pill"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="18 15 12 9 6 15"></polyline>
        </svg>
      </button>
    {/if}
  </div>
</header>

<div class="header-divider" role="separator" aria-orientation="horizontal"></div>

<style>
  .island-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 0 0 6px 0;
    margin-bottom: 6px;
    border-bottom: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    box-sizing: border-box;
    flex-shrink: 0;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
    min-height: 20px;
  }

  .status-indicator-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background-color: var(--island-green, #10b981);
    box-shadow: 0 0 6px rgba(16, 185, 129, 0.6);
    flex-shrink: 0;
  }

  .status-indicator-dot.media-dot {
    background-color: var(--island-accent, #3b82f6);
    box-shadow: 0 0 6px rgba(59, 130, 246, 0.6);
  }

  .header-title {
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1;
    color: var(--island-text-secondary, #9ca3af);
    letter-spacing: 0.01em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    background: var(--island-card-bg, rgba(255, 255, 255, 0.06));
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    padding: 0;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
  }

  .icon-btn:hover {
    background: var(--island-card-hover, rgba(255, 255, 255, 0.16));
    border-color: var(--island-border-hover, rgba(255, 255, 255, 0.25));
    color: var(--island-text-primary, #ffffff);
  }

  .icon-btn:active {
    transform: scale(0.92);
  }

  .header-divider {
    display: none;
  }
</style>
