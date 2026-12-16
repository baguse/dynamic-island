<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { getCurrentWebview } from '@tauri-apps/api/webview';
  import type { UnlistenFn } from '@tauri-apps/api/event';
  import { islandState } from '../state/island.svelte';
  import IslandHeader from './IslandHeader.svelte';
  import AgentPreview from './AgentPreview.svelte';
  import MediaPreview from './MediaPreview.svelte';
  import NotificationBanner from './NotificationBanner.svelte';
  import SystemPreview from './SystemPreview.svelte';
  import SettingsPreview from './SettingsPreview.svelte';
  import GitPreview from './GitPreview.svelte';
  import EditorPreview from './EditorPreview.svelte';
  import PortsPreview from './PortsPreview.svelte';
  import DockerPreview from './DockerPreview.svelte';
  import HardwarePreview from './HardwarePreview.svelte';
  import ClipboardPreview from './ClipboardPreview.svelte';
  import DropShelfPreview from './DropShelfPreview.svelte';
  import TodoPreview from './TodoPreview.svelte';
  import FocusPreview from './FocusPreview.svelte';
  import PrayerPreview from './PrayerPreview.svelte';
  import PasswordsPreview from './PasswordsPreview.svelte';
  import AudioEqualizer from './AudioEqualizer.svelte';
  import AmbientSkyCanvas from './AmbientSkyCanvas.svelte';
  import PixelMascot from './PixelMascot.svelte';
  import { FUNNY_FOCUS_QUOTES } from '../state/island.svelte';
  import type { ModuleKey } from '../types';

  const media = $derived(islandState.currentMedia);
  const telemetry = $derived(islandState.telemetry);
  const agent = $derived(islandState.agent);
  const build = $derived(islandState.build);
  const git = $derived(islandState.git);
  const editor = $derived(islandState.editor);
  const hasActiveEditor = $derived(islandState.hasActiveEditor);
  const settings = $derived(islandState.settings);
  const isMicMuted = $derived(islandState.isMicMuted);
  const shelfCount = $derived(islandState.shelfCount);
  const pendingTodosCount = $derived(islandState.pendingTodosCount);
  const clipboardCount = $derived(islandState.clipboardHistoryCount);
  const weather = $derived(islandState.weather);
  const activePanelMode = $derived(
    islandState.activePanel || (islandState.mode !== 'idle' ? islandState.mode : (islandState.isFocusActive ? 'focus' : islandState.previousMode))
  );

  function getWeatherIcon(condition?: string, timePeriod?: string): string {
    if (!condition) return '🌤️';
    if (condition === 'rain') return '🌧️';
    if (condition === 'thunderstorm') return '⛈️';
    if (condition === 'snow') return '❄️';
    if (condition === 'fog') return '🌫️';
    if (condition === 'clouds') return '☁️';
    if (timePeriod === 'night') return '🌙';
    if (timePeriod === 'sunset' || timePeriod === 'dawn') return '🌅';
    return '☀️';
  }

  const weatherIcon = $derived(getWeatherIcon(weather?.condition, weather?.time_period));

  let funnyQuoteIdx = $state(0);
  let funnyQuoteTimer: ReturnType<typeof setInterval> | null = null;
  const currentFunnyQuote = $derived(FUNNY_FOCUS_QUOTES[funnyQuoteIdx % FUNNY_FOCUS_QUOTES.length]);

  let unlistenDragDrop: UnlistenFn | null = null;
  let isSurfaceDragOver = $state(false);

  onMount(async () => {
    funnyQuoteTimer = setInterval(() => {
      if (islandState.isFocusActive) {
        funnyQuoteIdx = (funnyQuoteIdx + 1) % FUNNY_FOCUS_QUOTES.length;
      }
    }, 4500);
    try {
      unlistenDragDrop = await getCurrentWebview().onDragDropEvent(async (event) => {
        if (event.payload.type === 'enter' || event.payload.type === 'over') {
          isSurfaceDragOver = true;
        } else if (event.payload.type === 'leave') {
          isSurfaceDragOver = false;
        } else if (event.payload.type === 'drop') {
          isSurfaceDragOver = false;
          if (event.payload.paths && event.payload.paths.length > 0) {
            await islandState.addShelfPaths(event.payload.paths);
            await islandState.openShelf();
          }
        }
      });
    } catch (err) {
      console.debug('Native drag-drop listener registration note:', err);
    }
  });

  onDestroy(() => {
    if (funnyQuoteTimer) {
      clearInterval(funnyQuoteTimer);
      funnyQuoteTimer = null;
    }
    if (unlistenDragDrop) {
      unlistenDragDrop();
      unlistenDragDrop = null;
    }
  });

  function handleSurfaceDragOver(e: DragEvent) {
    if (islandState.mode === 'settings') {
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    isSurfaceDragOver = true;
  }

  function handleSurfaceDragLeave(e: DragEvent) {
    e.preventDefault();
    isSurfaceDragOver = false;
  }

  async function handleSurfaceDrop(e: DragEvent) {
    if (islandState.mode === 'settings') {
      return;
    }
    if (e.dataTransfer?.types.includes('application/x-dynamic-island-module')) {
      return;
    }
    e.preventDefault();
    isSurfaceDragOver = false;
    if (!e.dataTransfer) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const paths: string[] = [];
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const p = (e.dataTransfer.files[i] as any).path;
        if (p) paths.push(p);
      }
      if (paths.length > 0) {
        await islandState.addShelfPaths(paths);
        await islandState.openShelf();
        return;
      }
    }

    const text = e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list');
    if (text) {
      await islandState.addShelfText(text);
      await islandState.openShelf();
    }
  }

  let isDraggingWindow = false;
  let justFinishedDrag = false;

  async function handleSurfacePointerDown(e: PointerEvent) {
    islandState.handleUserActivity();
    if (e.altKey || e.shiftKey || e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      isDraggingWindow = true;
      justFinishedDrag = true;
      try {
        await invoke('start_window_drag');
      } catch (err) {
        console.debug('start_window_drag note:', err);
      }
    }
  }

  async function handleWindowPointerUp() {
    if (isDraggingWindow) {
      isDraggingWindow = false;
      await islandState.saveCustomPosition();
      setTimeout(() => {
        justFinishedDrag = false;
      }, 200);
    }
  }

  function handleSurfaceClick(e: MouseEvent) {
    if ((e.target as HTMLElement | null)?.closest('.pill-media-actions, .pill-cycle-btn')) {
      return;
    }
    if (e.altKey || e.shiftKey || justFinishedDrag || isDraggingWindow) {
      justFinishedDrag = false;
      if (isDraggingWindow) {
        isDraggingWindow = false;
        islandState.saveCustomPosition();
      }
      return;
    }
    if (islandState.mode === 'idle' || islandState.isCollapsing) {
      if (islandState.isFocusActive) {
        islandState.openFocus();
      } else {
        islandState.expand();
      }
    }
  }

  function handleSurfaceMouseEnter() {
    islandState.handleSurfacePointerEnter();
  }

  function handleSurfaceMouseLeave() {
    islandState.handleSurfacePointerLeave();
  }

  function handleSurfacePointerMove() {
    islandState.handleSurfacePointerMove();
  }

  let lastWheelCycleAt = 0;
  function handleCompactPillWheel(e: WheelEvent) {
    if (islandState.mode !== 'idle' || islandState.activePillModules.length <= 1) {
      return;
    }
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(delta) < 4) return;
    e.preventDefault();
    e.stopPropagation();
    const now = Date.now();
    if (now - lastWheelCycleAt < 160) return;
    lastWheelCycleAt = now;
    islandState.cycleActivePillModule(delta > 0 ? 1 : -1);
  }

  let lastWheelVolumeAt = 0;
  let pillVolumeToast = $state<number | null>(null);
  let pillVolumeToastTimer: ReturnType<typeof setTimeout> | null = null;

  function handleMediaActionsWheel(e: WheelEvent) {
    if (islandState.mode !== 'idle') return;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(delta) < 2) return;
    e.preventDefault();
    e.stopPropagation();
    islandState.cancelHoverExpand();
    const now = Date.now();
    if (now - lastWheelVolumeAt < 70) return;
    lastWheelVolumeAt = now;
    const current = islandState.audio?.output_volume ?? 50;
    const step = delta < 0 ? 5 : -5;
    const next = Math.max(0, Math.min(100, current + step));
    pillVolumeToast = next;
    islandState.cancelHoverExpand(2000);
    if (pillVolumeToastTimer) clearTimeout(pillVolumeToastTimer);
    pillVolumeToastTimer = setTimeout(() => {
      pillVolumeToast = null;
      pillVolumeToastTimer = null;
    }, 1800);
    if (next !== current) {
      islandState.setOutputVolume(next);
    }
  }

  function handleOpenAgent(e: MouseEvent) {
    e.stopPropagation();
    islandState.openAgent();
  }

  function handleOpenMedia(e: MouseEvent) {
    e.stopPropagation();
    islandState.openMedia();
  }

  function handleOpenSystem(e: MouseEvent) {
    e.stopPropagation();
    islandState.openSystem();
  }

  function handleOpenSettings(e: MouseEvent) {
    e.stopPropagation();
    islandState.openSettings();
  }

  function handleOpenGit(e: MouseEvent) {
    e.stopPropagation();
    islandState.openGit();
  }

  function handleOpenEditor(e: MouseEvent) {
    e.stopPropagation();
    islandState.openEditor();
  }

  function handleOpenPorts(e: MouseEvent) {
    e.stopPropagation();
    islandState.openPorts();
  }

  function handleOpenDocker(e: MouseEvent) {
    e.stopPropagation();
    islandState.openDocker();
  }

  function handleOpenHardware(e: MouseEvent) {
    e.stopPropagation();
    islandState.openHardware();
  }

  function handleOpenClipboard(e: MouseEvent) {
    e.stopPropagation();
    islandState.openClipboard();
  }

  function handleOpenShelf(e: MouseEvent) {
    e.stopPropagation();
    islandState.openShelf();
  }

  function handleOpenTodo(e: MouseEvent) {
    e.stopPropagation();
    islandState.openTodo();
  }

  function handleOpenFocus(e?: MouseEvent) {
    if (e) e.stopPropagation();
    islandState.openFocus();
  }

  function handleOpenPrayer(e?: MouseEvent) {
    if (e) e.stopPropagation();
    islandState.openPrayer();
  }

  function handleMeetingClick(e: MouseEvent) {
    e.stopPropagation();
    if ((e.target as HTMLElement | null)?.closest('.pill-media-actions, .pill-cycle-btn')) {
      return;
    }
    // In meeting mode, clicking the island opens the Hardware Audio controls by default
    islandState.openHardware();
  }

  function handleMeetingAppRaise(e: MouseEvent) {
    e.stopPropagation();
    islandState.cancelHoverExpand(900);
    // Bring the meeting window directly to front
    islandState.focusMeetingApp();
  }

  function handleToggleMic(e: MouseEvent) {
    e.stopPropagation();
    islandState.toggleMicMute();
  }

  function handleTogglePlay(e: MouseEvent) {
    e.stopPropagation();
    islandState.togglePlayPause();
  }

  function handleCycleMonitor(e: MouseEvent) {
    e.stopPropagation();
    islandState.cycleMonitor();
  }

  function handleCyclePosition(e: MouseEvent) {
    e.stopPropagation();
    islandState.cyclePosition();
  }

  function handleSelectMonitor(e: MouseEvent, name: string) {
    e.stopPropagation();
    islandState.moveToMonitor(name);
  }

  const MODULE_TITLES: Record<string, string> = {
    media: 'Media Player',
    agent: 'AI Agent',
    build: 'Build Runner',
    git: 'Git Status',
    editor: 'Editor Presence',
    ports: 'Local Ports',
    docker: 'Docker Containers',
    hardware: 'Hardware & Audio',
    mic: 'Hardware & Audio',
    clipboard: 'Clipboard & Snippets',
    shelf: 'Drop Shelf',
    todo: 'To-Do List',
    focus: 'Focus Mode',
    prayer: 'Prayer Times',
    passwords: 'Password Vault',
    system: 'System Monitor',
    expanded: 'System Monitor',
    settings: 'Settings',
  };

  const activePanelTitle = $derived(MODULE_TITLES[activePanelMode] ?? 'Dynamic Island');

  let collapsedCategories = $state<Record<string, boolean>>({});
  let sidebarQuery = $state('');
  let sidebarSearchInput = $state<HTMLInputElement | null>(null);
  let showNotifHistory = $state(false);
  let pillArtFailed = $state(false);
  $effect(() => {
    void islandState.resolvedArtUrl;
    pillArtFailed = false;
  });

  function toggleCategory(cat: string, e: MouseEvent) {
    e.stopPropagation();
    collapsedCategories = {
      ...collapsedCategories,
      [cat]: !collapsedCategories[cat],
    };
  }

  const CATEGORY_MEMBERS: Record<string, string[]> = {
    PERSONAL: ['prayer', 'todo', 'focus'],
    DEVELOPER: ['agent', 'git', 'editor', 'ports', 'docker'],
    TOOLS: ['media', 'mic', 'clipboard', 'shelf', 'passwords'],
  };

  const pinnedRailModules = $derived.by(() => {
    const pinned = settings.pinned_tabs ?? [];
    return visibleRailModules.filter((k) => pinned.includes(k as ModuleKey));
  });

  const sidebarGroups = $derived.by(() => {
    const q = sidebarQuery.trim().toLowerCase();
    return (['PERSONAL', 'DEVELOPER', 'TOOLS'] as const)
      .map((cat) => ({
        name: cat,
        items: visibleRailModules.filter(
          (k) =>
            CATEGORY_MEMBERS[cat].includes(k) &&
            (!q || (MODULE_TITLES[k] || k).toLowerCase().includes(q) || k.includes(q))
        ),
      }))
      .filter((g) => g.items.length > 0);
  });

  const visibleRailModules = $derived.by(() => {
    const out: string[] = [];
    for (const key of islandState.moduleOrder) {
      if (key === 'system') continue; // Pinned at bottom
      if (key === 'build') continue;  // No standalone build view
      if (key === 'media' && !settings.show_media_in_pill) continue;
      if (key === 'agent' && !settings.show_agent_in_pill) continue;
      if (key === 'git' && !settings.show_git_in_pill) continue;
      if (key === 'editor' && !settings.show_editor_in_pill) continue;
      if (key === 'ports' && !settings.show_ports_in_pill) continue;
      if (key === 'docker' && !settings.show_docker_in_pill) continue;
      if (key === 'mic' && !settings.show_mic_in_pill) continue;
      if (key === 'clipboard' && !settings.show_clipboard_in_pill) continue;
      if (key === 'shelf' && !settings.show_shelf_in_pill) continue;
      if (key === 'todo' && !settings.show_todo_in_pill) continue;
      if (key === 'focus' && settings.show_focus_in_pill === false) continue;
      if (key === 'prayer' && !settings.show_prayer_in_pill) continue;
      if (key === 'passwords' && settings.show_passwords_in_pill === false) continue;
      out.push(key);
    }
    return out;
  });

  function openRailModule(e: MouseEvent, modKey: string) {
    e.stopPropagation();
    const map: Record<string, () => Promise<void>> = {
      media: () => islandState.openMedia(),
      agent: () => islandState.openAgent(),
      git: () => islandState.openGit(),
      editor: () => islandState.openEditor(),
      ports: () => islandState.openPorts(),
      docker: () => islandState.openDocker(),
      mic: () => islandState.openHardware(),
      hardware: () => islandState.openHardware(),
      clipboard: () => islandState.openClipboard(),
      shelf: () => islandState.openShelf(),
      todo: () => islandState.openTodo(),
      focus: () => islandState.openFocus(),
      prayer: () => islandState.openPrayer(),
      passwords: () => islandState.openPasswords(),
      system: () => islandState.openSystem(),
      settings: () => islandState.openSettings(),
    };
    map[modKey]?.();
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    islandState.handleUserActivity();
    if (islandState.mode === 'idle' || islandState.mode === 'notification') return;

    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
      if (e.key === 'Escape') {
        if (target === sidebarSearchInput && sidebarQuery) {
          sidebarQuery = '';
        } else {
          target.blur();
        }
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      sidebarSearchInput?.focus();
      return;
    }

    if (e.key === 'Escape') {
      if (showNotifHistory) {
        e.preventDefault();
        showNotifHistory = false;
        return;
      }
      e.preventDefault();
      islandState.collapse();
      return;
    }

    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= 9 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const targetKey = visibleRailModules[num - 1];
      if (targetKey) {
        e.preventDefault();
        openRailModule(new MouseEvent('click'), targetKey);
      }
    }
  }
</script>

<svelte:window
  onkeydown={handleWindowKeydown}
  onpointerdown={() => islandState.handleUserActivity()}
  onpointerup={handleWindowPointerUp}
  onwheel={() => islandState.handleUserActivity()}
  onblur={() => {
    if (isDraggingWindow) {
      handleWindowPointerUp();
    }
    islandState.handleWindowBlur();
  }}
/>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="island-surface"
  data-theme={islandState.settings.theme || 'dark'}
  class:compact={islandState.mode === 'idle' || islandState.isCollapsing}
  class:expanded={islandState.mode === 'expanded' && !islandState.isCollapsing}
  class:agent={islandState.mode === 'agent' && !islandState.isCollapsing}
  class:media={islandState.mode === 'media' && !islandState.isCollapsing}
  class:notification={islandState.mode === 'notification' && !islandState.isCollapsing}
  class:system={islandState.mode === 'system' && !islandState.isCollapsing}
  class:settings={islandState.mode === 'settings' && !islandState.isCollapsing}
  class:git={islandState.mode === 'git' && !islandState.isCollapsing}
  class:editor={islandState.mode === 'editor' && !islandState.isCollapsing}
  class:ports={islandState.mode === 'ports' && !islandState.isCollapsing}
  class:docker={islandState.mode === 'docker' && !islandState.isCollapsing}
  class:hardware={islandState.mode === 'hardware' && !islandState.isCollapsing}
  class:clipboard={islandState.mode === 'clipboard' && !islandState.isCollapsing}
  class:shelf={islandState.mode === 'shelf' && !islandState.isCollapsing}
  class:todo={islandState.mode === 'todo' && !islandState.isCollapsing}
  class:focus={islandState.mode === 'focus' && !islandState.isCollapsing}
  class:surface-drag-over={isSurfaceDragOver}
  class:focus-active={(islandState.mode === 'idle' || islandState.isCollapsing) && islandState.isFocusActive}
  class:dev-build-active={(islandState.mode === 'idle' || islandState.isCollapsing) && islandState.hasActiveBuild}
  class:agent-active={(islandState.mode === 'idle' || islandState.isCollapsing) && islandState.hasActiveAgent}
  class:review-active={(islandState.mode === 'idle' || islandState.isCollapsing) && islandState.hasActiveAgent && agent.state === 'review'}
  class:media-active={(islandState.mode === 'idle' || islandState.isCollapsing) && islandState.hasActiveMedia}
  class:is-expanding={islandState.isExpanding}
  class:is-collapsing={islandState.isCollapsing}
  role={islandState.mode === 'idle' || islandState.isCollapsing ? 'button' : 'region'}
  tabindex={islandState.mode === 'idle' || islandState.isCollapsing ? 0 : -1}
  aria-label={islandState.mode === 'idle' || islandState.isCollapsing ? 'Expand Dynamic Island' : 'Dynamic Island'}
  onclick={handleSurfaceClick}
  onpointerdown={handleSurfacePointerDown}
  onpointerup={handleWindowPointerUp}
  onkeydown={(e) => {
    if ((islandState.mode === 'idle' || islandState.isCollapsing) && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      islandState.expand();
    }
  }}
  onmouseenter={handleSurfaceMouseEnter}
  onmouseleave={handleSurfaceMouseLeave}
  onpointermove={handleSurfacePointerMove}
  ondragover={handleSurfaceDragOver}
  ondragleave={handleSurfaceDragLeave}
  ondrop={handleSurfaceDrop}
  style="width: {islandState.dimensions.width}px; min-height: {islandState.dimensions.height}px; height: {islandState.dimensions.height}px;"
>
  <AmbientSkyCanvas isExpanded={islandState.mode !== 'idle' && !islandState.isCollapsing} />

  {#if islandState.mode === 'idle' || islandState.isCollapsing}
    <div
      class="compact-pill-wrapper"
      class:is-collapsing={islandState.isCollapsing}
      class:is-expanding={islandState.isExpanding}
    >
      {#key islandState.activePillModule ?? 'idle'}
      <div class="compact-pill-stage">
      {#if islandState.activePillModule === 'meeting' && islandState.meeting}
        <!-- Compact Pill with Live Meeting / Call Mode (Zoom, Discord, Meet, Slack, Teams) -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          class="pill-content meeting-pill"
          onclick={handleMeetingClick}
          role="button"
          tabindex="0"
          title="In Call: {islandState.meeting.title} • Click to open Hardware Audio Controls"
        >
          <div class="pill-left">
            <PixelMascot size="sm" />
            <div
              class="meeting-icon-bubble"
              class:mic-active={islandState.meeting.mic_active && !islandState.meeting.is_muted}
              onclick={handleMeetingAppRaise}
              role="button"
              tabindex="0"
              title="Click to raise {islandState.meeting.app_name} to front"
            >
              <span class="meeting-platform-icon">
                {#if islandState.meeting.platform === 'zoom'}
                  🟦
                {:else if islandState.meeting.platform === 'discord'}
                  🎧
                {:else if islandState.meeting.platform === 'google_meet'}
                  📹
                {:else if islandState.meeting.platform === 'slack'}
                  💬
                {:else if islandState.meeting.platform === 'teams'}
                  👥
                {:else}
                  📞
                {/if}
              </span>
              <span
                class="meeting-mic-dot"
                class:active={islandState.meeting.mic_active && !islandState.meeting.is_muted}
                class:muted={islandState.meeting.is_muted || !islandState.meeting.mic_active}
              ></span>
            </div>
            <div class="pill-media-text meeting-pill-text">
              <span class="pill-track-title meeting-title-text">{islandState.meeting.title}</span>
              <span class="pill-track-artist meeting-sub-text">
                {islandState.meeting.app_name} • {islandState.meetingFormattedDuration}
              </span>
            </div>
          </div>
          <div
            class="pill-right pill-media-actions pill-meeting-actions"
            class:is-flush-right={islandState.activePillModules.length <= 1}
            role="group"
            aria-label="Meeting controls"
            onmouseenter={() => islandState.cancelHoverExpand(400)}
            onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
            onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
            onwheel={handleMediaActionsWheel}
          >
            <button
              type="button"
              class="pill-action-btn"
              class:is-muted={islandState.isMicMuted}
              class:is-mic-live={!islandState.isMicMuted}
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.toggleMicMute(); }}
              title={islandState.isMicMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              aria-label={islandState.isMicMuted ? 'Unmute Microphone' : 'Mute Microphone'}
            >
              {#if islandState.isMicMuted}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="1" y1="1" x2="23" y2="23"></line>
                  <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path>
                  <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path>
                  <line x1="12" y1="19" x2="12" y2="23"></line>
                  <line x1="8" y1="23" x2="16" y2="23"></line>
                </svg>
              {:else}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                  <line x1="12" y1="19" x2="12" y2="23"></line>
                  <line x1="8" y1="23" x2="16" y2="23"></line>
                </svg>
              {/if}
            </button>
            <button
              type="button"
              class="pill-action-btn"
              class:is-muted={islandState.audio?.output_muted}
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.toggleOutputMute(); }}
              title={islandState.audio?.output_muted ? 'Unmute Speaker' : 'Mute Speaker'}
              aria-label={islandState.audio?.output_muted ? 'Unmute Speaker' : 'Mute Speaker'}
            >
              {#if islandState.audio?.output_muted || (islandState.audio?.output_volume ?? 50) === 0}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <line x1="23" y1="9" x2="17" y2="15"></line>
                  <line x1="17" y1="9" x2="23" y2="15"></line>
                </svg>
              {:else}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                </svg>
              {/if}
            </button>
            {#if pillVolumeToast !== null}
              <span class="pill-volume-toast tabular-nums">{pillVolumeToast}%</span>
            {/if}
            <button
              type="button"
              class="pill-action-btn"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.focusMeetingApp(); }}
              title="Bring {islandState.meeting.app_name} window to front"
              aria-label="Focus {islandState.meeting.app_name}"
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="15 3 21 3 21 9"></polyline>
                <polyline points="9 21 3 21 3 15"></polyline>
                <line x1="21" y1="3" x2="14" y2="10"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            </button>
          </div>
        </div>
      {:else if islandState.activePillModule === 'focus' && islandState.isFocusActive}
        <!-- Compact Pill with Active Focus Mode + Micro Progress Ring -->
        {@const focusProgress = Math.min(1, Math.max(0, 1 - islandState.focusSession.remainingSeconds / Math.max(1, islandState.focusSession.totalDurationSeconds)))}
        <div class="pill-content focus-pill">
          <div class="pill-left">
            <PixelMascot size="sm" stateOverride="typing" />
            <div class="pill-ring-wrap" title="{Math.round(focusProgress * 100)}% complete">
              <svg class="pill-ring-svg" width="20" height="20" viewBox="0 0 20 20">
                <circle class="pill-ring-track" cx="10" cy="10" r="8" />
                <circle
                  class="pill-ring-fill"
                  cx="10"
                  cy="10"
                  r="8"
                  stroke-dasharray="50.26"
                  stroke-dashoffset={50.26 * (1 - focusProgress)}
                />
              </svg>
              <span class="focus-flame-icon" class:pulsing={!islandState.isFocusPaused} aria-hidden="true">🔥</span>
            </div>
            <div class="pill-media-text focus-pill-text">
              <span class="pill-track-title focus-time-digits tabular-nums">{islandState.focusRemainingFormatted}</span>
              <span class="pill-track-artist focus-quote-text">{currentFunnyQuote}</span>
            </div>
          </div>
          <div
            class="pill-right pill-media-actions pill-focus-actions"
            class:is-flush-right={islandState.activePillModules.length <= 1}
            role="group"
            aria-label="Focus session controls"
            onmouseenter={() => islandState.cancelHoverExpand(400)}
            onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
            onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
          >
            <button
              type="button"
              class="pill-action-btn pill-action-focus-toggle"
              class:is-running={!islandState.isFocusPaused}
              onclick={(e) => {
                e.stopPropagation();
                islandState.cancelHoverExpand(900);
                if (islandState.isFocusPaused) islandState.resumeFocus();
                else islandState.pauseFocus();
              }}
              title={islandState.isFocusPaused ? 'Resume Focus' : 'Pause Focus'}
              aria-label={islandState.isFocusPaused ? 'Resume Focus' : 'Pause Focus'}
            >
              {#if islandState.isFocusPaused}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="6 3 20 12 6 21 6 3"></polygon>
                </svg>
              {:else}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1"></rect>
                  <rect x="14" y="4" width="4" height="16" rx="1"></rect>
                </svg>
              {/if}
            </button>
            <button
              type="button"
              class="pill-action-btn pill-action-text"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.extendFocus(5); }}
              title="Add 5 minutes"
              aria-label="Add 5 minutes"
            >
              +5m
            </button>
            <button
              type="button"
              class="pill-action-btn pill-action-stop"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.stopFocus(true); }}
              title="Stop Focus Session"
              aria-label="Stop Focus Session"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <rect x="5" y="5" width="14" height="14" rx="2"></rect>
              </svg>
            </button>
          </div>
        </div>
      {:else if islandState.activePillModule === 'prayer' && islandState.nextPrayer}
        <!-- Compact Pill with Imminent Prayer Alert -->
        <div class="pill-content prayer-pill">
          <div class="pill-left">
            <PixelMascot size="sm" />
            <span class="prayer-pill-glow-icon" aria-hidden="true">🕌</span>
            <div class="pill-media-text">
              <span class="pill-track-title">{islandState.nextPrayer.label}</span>
              <span class="pill-track-artist">{islandState.nextPrayerCountdownFormatted} until adhan</span>
            </div>
          </div>
          <div
            class="pill-right pill-media-actions"
            class:is-flush-right={islandState.activePillModules.length <= 1}
            role="group"
            aria-label="Prayer quick actions"
            onmouseenter={() => islandState.cancelHoverExpand(400)}
            onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
            onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
          >
            <span class="pill-badge pill-badge-prayer-imminent tabular-nums">
              {islandState.nextPrayer.time}
            </span>
            <button
              type="button"
              class="pill-action-btn"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.openPrayer(); }}
              title="Open Prayer Schedule"
              aria-label="Open Prayer Schedule"
            >
              ↗
            </button>
          </div>
        </div>
      {:else if islandState.activePillModule === 'build'}
        <!-- Compact Pill with Active Terminal Build -->
        <div class="pill-content">
          <div class="pill-left">
            <PixelMascot size="sm" />
            <span class="spinner build-spinner" aria-hidden="true"></span>
            <div class="pill-media-text">
              <span class="pill-track-title">{build.command}</span>
              <span class="pill-track-artist">Running</span>
            </div>
          </div>
          <div
            class="pill-right pill-media-actions"
            class:is-flush-right={islandState.activePillModules.length <= 1}
            role="group"
            aria-label="Build quick actions"
            onmouseenter={() => islandState.cancelHoverExpand(400)}
            onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
            onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
          >
            <button
              type="button"
              class="pill-action-btn pill-action-text"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.openAgent(); }}
              title="Open Build & Agent Status"
              aria-label="Open Build Status"
            >
              Logs
            </button>
          </div>
        </div>
      {:else if islandState.activePillModule === 'agent'}
        <!-- Compact Pill with Active AI Agent -->
        <div class="pill-content">
          <div class="pill-left">
            <PixelMascot size="sm" />
            <span class="agent-pill-dot state-{agent.state}" aria-hidden="true"></span>
            <div class="pill-media-text">
              <span class="pill-track-title">{agent.task || agent.name}</span>
              <span class="pill-track-artist tabular-nums">
                {#if agent.state === 'review' && islandState.reviewCountdownFormatted}
                  ⏱ {islandState.reviewCountdownFormatted}
                {:else}
                  {agent.state}
                {/if}
              </span>
            </div>
          </div>
          {#if agent.state === 'review'}
            <div
              class="pill-right pill-media-actions pill-review-actions"
              class:is-flush-right={islandState.activePillModules.length <= 1}
              role="group"
              aria-label="AI Agent review actions"
              onmouseenter={() => islandState.cancelHoverExpand(400)}
              onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
              onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
            >
              <button
                type="button"
                class="pill-action-btn pill-action-approve"
                onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.approveAgentReview(); }}
                title="Approve & Apply"
                aria-label="Approve & Apply"
              >
                ✓
              </button>
              <button
                type="button"
                class="pill-action-btn pill-action-stop"
                onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.rejectAgentReview(); }}
                title="Discard"
                aria-label="Discard"
              >
                ✕
              </button>
            </div>
          {:else}
            <div class="pill-right">
              {#if agent.progress !== null && agent.progress !== undefined}
                <span class="pill-badge pill-badge-agent">{agent.progress}%</span>
              {:else}
                <span class="pill-badge pill-badge-agent">{agent.state}</span>
              {/if}
            </div>
          {/if}
        </div>
      {:else if islandState.activePillModule === 'media' && media}
        <!-- Compact Pill with Media Controls (+ Optional 2-Line Live Lyrics) -->
        {@const pillLyric = settings.show_lyrics_in_pill && islandState.isPlaying ? islandState.activeLyricText : null}
        {@const nextPillLyric = pillLyric ? islandState.nextLyricText : null}
        <div class="pill-content media-pill" class:has-lyric={!!pillLyric}>
          <div class="pill-left">
            <PixelMascot size="sm" />
            {#if islandState.resolvedArtUrl && !pillArtFailed}
              <img
                src={islandState.resolvedArtUrl}
                alt=""
                class="pill-mini-art"
                onerror={() => { pillArtFailed = true; }}
              />
            {/if}
            <AudioEqualizer size="sm" isPlaying={islandState.isPlaying} />
            <div class="pill-media-text">
              <span class="pill-track-title">{media.title}</span>
              {#if pillLyric}
                <div class="pill-lyric-stack">
                  <span class="pill-lyric-line" title={pillLyric}>♪ {pillLyric}</span>
                  {#if nextPillLyric}
                    <span class="pill-lyric-next" title={nextPillLyric}>{nextPillLyric}</span>
                  {/if}
                </div>
              {:else}
                <span class="pill-track-artist">{media.artist}</span>
              {/if}
            </div>
          </div>

          <div
            class="pill-right pill-media-actions"
            class:is-flush-right={islandState.activePillModules.length <= 1}
            role="group"
            aria-label="Media playback controls"
            title="Media controls • Scroll for volume"
            onmouseenter={() => islandState.cancelHoverExpand(400)}
            onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
            onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
            onwheel={handleMediaActionsWheel}
          >
            <button
              type="button"
              class="pill-action-btn"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.previousTrack(); }}
              title="Previous Track"
              aria-label="Previous Track"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="19 20 9 12 19 4 19 20"></polygon>
                <line x1="5" y1="19" x2="5" y2="5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"></line>
              </svg>
            </button>
            <button
              type="button"
              class="pill-action-btn pill-action-play"
              class:is-playing={islandState.isPlaying}
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.togglePlayPause(); }}
              title={islandState.isPlaying ? 'Pause' : 'Play'}
              aria-label={islandState.isPlaying ? 'Pause' : 'Play'}
            >
              {#if islandState.isPlaying}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1"></rect>
                  <rect x="14" y="4" width="4" height="16" rx="1"></rect>
                </svg>
              {:else}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="6 3 20 12 6 21 6 3"></polygon>
                </svg>
              {/if}
            </button>
            <button
              type="button"
              class="pill-action-btn"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.nextTrack(); }}
              title="Next Track"
              aria-label="Next Track"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 4 15 12 5 20 5 4"></polygon>
                <line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"></line>
              </svg>
            </button>
            <button
              type="button"
              class="pill-action-btn"
              class:is-muted={islandState.audio?.output_muted}
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.toggleOutputMute(); }}
              title={islandState.audio?.output_muted ? 'Unmute' : 'Mute'}
              aria-label={islandState.audio?.output_muted ? 'Unmute' : 'Mute'}
            >
              {#if islandState.audio?.output_muted || (islandState.audio?.output_volume ?? 50) === 0}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <line x1="23" y1="9" x2="17" y2="15"></line>
                  <line x1="17" y1="9" x2="23" y2="15"></line>
                </svg>
              {:else}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                </svg>
              {/if}
            </button>
            {#if pillVolumeToast !== null}
              <span class="pill-volume-toast tabular-nums">{pillVolumeToast}%</span>
            {/if}
          </div>
        </div>
      {:else if islandState.activePillModule === 'git'}
        <!-- Compact Pill with Git Status -->
        <div class="pill-content">
          <div class="pill-left">
            <svg class="git-pill-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <line x1="6" y1="3" x2="6" y2="15"></line>
              <circle cx="18" cy="6" r="3"></circle>
              <circle cx="6" cy="18" r="3"></circle>
              <path d="M18 9a9 9 0 0 1-9 9"></path>
            </svg>
            <div class="pill-media-text">
              <span class="pill-track-title">{git.branch || 'git'}</span>
              <span class="pill-track-artist">
                {#if islandState.gitDirtyCount > 0}
                  *{islandState.gitDirtyCount} dirty
                {:else}
                  clean
                {/if}
              </span>
            </div>
          </div>
          <div
            class="pill-right pill-media-actions"
            class:is-flush-right={islandState.activePillModules.length <= 1}
            role="group"
            aria-label="Git quick actions"
            onmouseenter={() => islandState.cancelHoverExpand(400)}
            onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
            onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
          >
            {#if git.ahead > 0 || git.behind > 0}
              <span class="pill-badge pill-badge-git" title="{git.ahead} to push, {git.behind} to pull">
                {#if git.ahead > 0}↑{git.ahead}{/if}{#if git.behind > 0}↓{git.behind}{/if}
              </span>
            {:else if islandState.gitDirtyCount > 0}
              <span class="pill-badge pill-badge-git-dirty">*{islandState.gitDirtyCount}</span>
            {:else}
              <span class="pill-badge pill-badge-git-clean">✓</span>
            {/if}
            <button
              type="button"
              class="pill-action-btn"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.refreshGitStatus(); }}
              title="Refresh Git status"
              aria-label="Refresh Git status"
            >
              ↻
            </button>
          </div>
        </div>
      {:else if islandState.activePillModule === 'editor' && editor}
        <!-- Compact Pill with Editor Presence -->
        <div class="pill-content">
          <div class="pill-left">
            <svg class="editor-pill-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="16 18 22 12 16 6"></polyline>
              <polyline points="8 6 2 12 8 18"></polyline>
            </svg>
            <div class="pill-media-text">
              <span class="pill-track-title">{editor.file_name}</span>
              <span class="pill-track-artist">{editor.workspace || editor.editor}</span>
            </div>
          </div>
          <div
            class="pill-right pill-media-actions"
            class:is-flush-right={islandState.activePillModules.length <= 1}
            role="group"
            aria-label="Editor quick actions"
            onmouseenter={() => islandState.cancelHoverExpand(400)}
            onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
            onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
          >
            <span class="pill-badge pill-badge-editor">
              {editor.line ? `:${editor.line}` : editor.state}
            </span>
            <button
              type="button"
              class="pill-action-btn"
              onclick={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); islandState.openEditor(); }}
              title="Open Editor Presence"
              aria-label="Open Editor Presence"
            >
              ↗
            </button>
          </div>
        </div>
      {:else}
        <!-- Compact Idle Pill (Clean, max 2 badges) -->
        <div class="pill-content idle-pill">
          <div class="pill-left">
            <PixelMascot size="sm" />
            <span class="status-dot-pulse" aria-hidden="true"></span>
            <span class="pill-title">Dynamic Island</span>
          </div>
          <div class="pill-right">
            {#if isMicMuted && settings.show_mic_in_pill}
              <span class="pill-badge pill-badge-mic-muted" title="Microphone is MUTED">
                <span class="mic-dot-pulse" aria-hidden="true"></span>
                Muted
              </span>
            {:else if islandState.isBatteryLow && telemetry?.battery && settings.show_battery_alert}
              <span class="pill-badge pill-badge-alert" title="Battery Low">
                🪫 {telemetry.battery.percent}%
              </span>
            {:else}
              {#if islandState.nextPrayer && settings.show_prayer_in_pill}
                <span
                  class="pill-badge pill-badge-prayer-idle tabular-nums"
                  class:imminent={islandState.isPrayerImminent}
                  title="Next: {islandState.nextPrayer.label} at {islandState.nextPrayer.time} ({islandState.nextPrayerCountdownFormatted} remaining)"
                >
                  🕌 {islandState.nextPrayer.time}
                </span>
              {:else if pendingTodosCount > 0 && settings.show_todo_in_pill}
                <span class="pill-badge pill-badge-todo tabular-nums" title="{pendingTodosCount} pending tasks">
                  📝 {pendingTodosCount}
                </span>
              {:else if shelfCount > 0 && settings.show_shelf_in_pill}
                <span class="pill-badge pill-badge-shelf tabular-nums" title="{shelfCount} items on shelf">
                  📁 {shelfCount}
                </span>
              {/if}

              {#if telemetry && settings.show_system_in_pill}
                <span class="pill-badge pill-badge-sys tabular-nums" title="CPU: {telemetry.cpu_percent.toFixed(1)}% | RAM: {telemetry.mem_percent.toFixed(1)}%">
                  {Math.round(telemetry.cpu_percent)}% · {Math.round(telemetry.mem_percent)}%
                </span>
              {:else if weather && settings.ambient_sky_enabled}
                <span class="pill-badge pill-badge-weather tabular-nums" title="{weather.description || 'Weather'} • {weather.location || 'Local'}">
                  <span class="pill-weather-icon">{weatherIcon}</span>
                  <span>{Math.round(weather.temp_c)}°</span>
                </span>
              {:else if islandState.runningDockerCount > 0 && settings.show_docker_in_pill}
                <span class="pill-badge pill-badge-docker tabular-nums" title="{islandState.runningDockerCount} Docker containers running">
                  🐳 {islandState.runningDockerCount}
                </span>
              {:else if islandState.webPortsCount > 0 && settings.show_ports_in_pill}
                <span class="pill-badge pill-badge-ports tabular-nums" title="{islandState.webPortsCount} web servers listening">
                  🌐 {islandState.webPortsCount}
                </span>
              {/if}
            {/if}
          </div>
        </div>
      {/if}
      </div>
      {/key}

      {#if islandState.activePillModules.length > 1}
        {@const activeIdx = islandState.activePillModule ? islandState.activePillModules.indexOf(islandState.activePillModule) : 0}
        <button
          type="button"
          class="pill-cycle-btn tabular-nums"
          onmouseenter={() => islandState.cancelHoverExpand(400)}
          onpointermove={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(400); }}
          onpointerdown={(e) => { e.stopPropagation(); islandState.cancelHoverExpand(900); }}
          onwheel={handleCompactPillWheel}
          onclick={(e) => { e.stopPropagation(); islandState.cycleActivePillModule(); }}
          title="Click or scroll to switch ({activeIdx + 1} of {islandState.activePillModules.length})"
          aria-label="Switch active activity"
        >
          {activeIdx + 1}/{islandState.activePillModules.length} ↻
        </button>
      {/if}
    </div>
  {/if}

  {#if islandState.mode !== 'idle' || islandState.isCollapsing}
    <!-- Expanded Panel / Modal States -->
    <div
      class="expanded-panel-wrapper"
      class:is-expanding={islandState.isExpanding}
      class:is-collapsing={islandState.isCollapsing}
    >
      {#if activePanelMode === 'notification'}
        <!-- Notification Banner Mode -->
        <NotificationBanner />
      {:else}
        <!-- Unified Side-by-Side Dashboard Layout -->
        <div class="dashboard-container">
          <!-- Modern Glass Topbar (40px) -->
          <header class="dashboard-topbar">
            <div class="topbar-left">
              <PixelMascot size="sm" />
              <span class="topbar-title">{activePanelTitle}</span>
              <button
                type="button"
                class="topbar-chip-btn position-btn"
                onclick={handleCyclePosition}
                title="Click to cycle position: Center ➔ Right ➔ Left (Quick Dodge)"
              >
                Pos: {(settings.horizontal_position || 'center').toUpperCase()} ⮂
              </button>
              {#if islandState.monitors.length > 1}
                <button
                  type="button"
                  class="topbar-chip-btn monitor-btn"
                  onclick={handleCycleMonitor}
                  title="Click to cycle Dynamic Island to next monitor"
                >
                  Screen: {islandState.currentMonitorName} ⮂
                </button>
              {:else}
                <span class="topbar-chip-btn non-clickable">Screen: {islandState.currentMonitorName}</span>
              {/if}
            </div>

            <div class="topbar-right">
              {#if weather && settings.ambient_sky_enabled}
                <button
                  type="button"
                  class="topbar-weather-badge"
                  onclick={(e) => { e.stopPropagation(); islandState.refreshWeather(); }}
                  title="{weather.description || 'Weather'}, {Math.round(weather.temp_c)}°C in {weather.location || 'Local'} • Click to refresh"
                >
                  <span class="weather-icon">{weatherIcon}</span>
                  <span class="weather-temp">{Math.round(weather.temp_c)}°C</span>
                </button>
              {/if}

              <button
                type="button"
                class="topbar-mic-badge"
                class:muted={isMicMuted}
                onclick={handleToggleMic}
                title={isMicMuted ? 'Microphone is MUTED (Click to Unmute)' : 'Microphone is LIVE (Click to Mute)'}
              >
                <span class="mic-dot" class:muted-pulse={isMicMuted} class:active={!isMicMuted}></span>
                <span class="mic-text">{isMicMuted ? 'Muted' : 'Mic Active'}</span>
              </button>

              <button
                type="button"
                class="topbar-icon-btn notif-bell-btn"
                class:has-unread={islandState.unreadNotificationsCount > 0}
                onclick={(e) => {
                  e.stopPropagation();
                  showNotifHistory = !showNotifHistory;
                  if (showNotifHistory) islandState.markNotificationsRead();
                }}
                title="Recent Notifications ({islandState.notificationHistory.length})"
                aria-label="Recent Notifications"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                </svg>
                {#if islandState.unreadNotificationsCount > 0}
                  <span class="notif-unread-dot" aria-hidden="true"></span>
                {/if}
              </button>

              <button
                type="button"
                class="topbar-icon-btn collapse-btn"
                onclick={(e) => { e.stopPropagation(); islandState.collapse(); }}
                title="Collapse to compact pill (Esc)"
                aria-label="Collapse Island"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="18 15 12 9 6 15"></polyline>
                </svg>
              </button>
            </div>
          </header>

          <!-- Main Area: Modern Glass Sidebar + Detail Pane -->
          {#if showNotifHistory}
            <div class="notif-history-popover" role="dialog" aria-label="Recent Notifications">
              <div class="notif-history-header">
                <span>Recent Alerts</span>
                <div class="notif-history-actions">
                  {#if islandState.notificationHistory.length > 0}
                    <button type="button" class="notif-clear-btn" onclick={() => islandState.clearNotificationHistory()}>Clear</button>
                  {/if}
                  <button type="button" class="notif-clear-btn" onclick={() => (showNotifHistory = false)}>✕</button>
                </div>
              </div>
              {#if islandState.notificationHistory.length === 0}
                <p class="notif-history-empty">No recent alerts in this session.</p>
              {:else}
                <div class="notif-history-list">
                  {#each islandState.notificationHistory as item (item.id + item.receivedAt)}
                    <button
                      type="button"
                      class="notif-history-item"
                      onclick={() => {
                        showNotifHistory = false;
                        if (item.id?.startsWith('agent-review') || islandState.agent.state === 'review') {
                          islandState.openAgent();
                        }
                      }}
                    >
                      <div class="notif-history-top">
                        <span class="notif-history-title">{item.title}</span>
                        <span class="notif-history-time tabular-nums">{item.receivedAt}</span>
                      </div>
                      <span class="notif-history-msg">{item.message}</span>
                    </button>
                  {/each}
                </div>
              {/if}
            </div>
          {/if}

          <div class="dashboard-body">
            <!-- Left Glass Navigation Sidebar (236px) -->
            <aside class="dashboard-sidebar" aria-label="Module Navigation">
              <div class="sidebar-search-wrap">
                <input
                  bind:this={sidebarSearchInput}
                  type="text"
                  class="sidebar-search-input"
                  placeholder="Search tabs... (Ctrl+K)"
                  bind:value={sidebarQuery}
                  aria-label="Search modules"
                />
                {#if sidebarQuery}
                  <button type="button" class="sidebar-search-clear" onclick={() => (sidebarQuery = '')} aria-label="Clear search">×</button>
                {/if}
              </div>

              <nav class="sidebar-nav">
                {#if pinnedRailModules.length > 0 && !sidebarQuery.trim()}
                  <div class="sidebar-cat-label">PINNED</div>
                  {#each pinnedRailModules as modKey (modKey)}
                    {@const isActive = (modKey === 'mic' ? activePanelMode === 'hardware' : activePanelMode === modKey)}
                    <div class="nav-tab-row">
                      <button
                        type="button"
                        class="nav-tab-btn"
                        class:active={isActive}
                        onclick={(e) => openRailModule(e, modKey)}
                      >
                        <div class="tab-icon-pill">★</div>
                        <div class="tab-content">
                          <span class="tab-title">{MODULE_TITLES[modKey] || modKey}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        class="nav-pin-btn pinned"
                        title="Unpin {MODULE_TITLES[modKey] || modKey}"
                        onclick={(e) => { e.stopPropagation(); islandState.togglePinnedTab(modKey as ModuleKey); }}
                      >★</button>
                    </div>
                  {/each}
                {/if}

                {#each sidebarGroups as group (group.name)}
                  <button
                    type="button"
                    class="sidebar-cat-header"
                    onclick={(e) => toggleCategory(group.name, e)}
                    aria-expanded={Boolean(sidebarQuery.trim()) || !collapsedCategories[group.name]}
                  >
                    <span>{group.name}</span>
                    <span class="cat-chevron" class:collapsed={!sidebarQuery.trim() && collapsedCategories[group.name]}>▾</span>
                  </button>

                  {#if sidebarQuery.trim() || !collapsedCategories[group.name]}
                    {#each group.items as modKey (modKey)}
                  {@const isActive = (modKey === 'mic' ? activePanelMode === 'hardware' : activePanelMode === modKey)}
                  {@const isPinned = (settings.pinned_tabs ?? []).includes(modKey as ModuleKey)}
                  <div class="nav-tab-row">
                  <button
                    type="button"
                    class="nav-tab-btn"
                    class:active={isActive}
                    onclick={(e) => openRailModule(e, modKey)}
                  >
                    <div class="tab-icon-pill">
                      {#if modKey === 'media'}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <path d="M9 18V5l12-2v13"></path>
                          <circle cx="6" cy="18" r="3"></circle>
                          <circle cx="18" cy="16" r="3"></circle>
                        </svg>
                      {:else if modKey === 'agent'}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <rect x="3" y="11" width="18" height="10" rx="2"></rect>
                          <circle cx="12" cy="5" r="2"></circle>
                          <path d="M12 7v4"></path>
                        </svg>
                      {:else if modKey === 'git'}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <line x1="6" y1="3" x2="6" y2="15"></line>
                          <circle cx="18" cy="6" r="3"></circle>
                          <circle cx="6" cy="18" r="3"></circle>
                          <path d="M18 9a9 9 0 0 1-9 9"></path>
                        </svg>
                      {:else if modKey === 'editor'}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <polyline points="16 18 22 12 16 6"></polyline>
                          <polyline points="8 6 2 12 8 18"></polyline>
                        </svg>
                      {:else if modKey === 'ports'}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="2" y1="12" x2="22" y2="12"></line>
                          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                        </svg>
                      {:else if modKey === 'docker'}
                        <span>🐳</span>
                      {:else if modKey === 'mic'}
                        <span>{isMicMuted ? '🔇' : '🎙️'}</span>
                      {:else if modKey === 'clipboard'}
                        <span>📋</span>
                      {:else if modKey === 'shelf'}
                        <span>📁</span>
                      {:else if modKey === 'todo'}
                        <span>📝</span>
                      {:else if modKey === 'focus'}
                        <span>🔥</span>
                      {:else if modKey === 'prayer'}
                        <span>🕌</span>
                      {:else if modKey === 'passwords'}
                        <span>🔐</span>
                      {/if}
                    </div>

                    <div class="tab-content">
                      <span class="tab-title">{MODULE_TITLES[modKey] || modKey}</span>
                      <span class="tab-sub">
                        {#if modKey === 'media'}
                          {islandState.hasActiveMedia && media ? media.title : 'MPRIS Audio'}
                        {:else if modKey === 'agent'}
                          {#if agent.state === 'review'}
                            <span class="tab-badge-review">Review Ready</span>
                          {:else if agent.state === 'working'}
                            Working...
                          {:else if agent.state === 'thinking'}
                            Thinking...
                          {:else}
                            Agent Companion
                          {/if}
                        {:else if modKey === 'git'}
                          {git.is_repo ? `⎇ ${git.branch || 'git'} ${islandState.gitDirtyCount > 0 ? `*${islandState.gitDirtyCount}` : '✓'}` : 'No active repo'}
                        {:else if modKey === 'editor'}
                          {hasActiveEditor && editor ? editor.file_name : 'VS Code / Cursor'}
                        {:else if modKey === 'ports'}
                          {islandState.webPortsCount} web servers
                        {:else if modKey === 'docker'}
                          {islandState.runningDockerCount} containers
                        {:else if modKey === 'mic'}
                          {isMicMuted ? 'Muted' : 'Active'} • {islandState.activeOutputDeviceName}
                        {:else if modKey === 'clipboard'}
                          {clipboardCount} items
                        {:else if modKey === 'shelf'}
                          {shelfCount} parked items
                        {:else if modKey === 'todo'}
                          {pendingTodosCount} pending tasks
                        {:else if modKey === 'focus'}
                          {islandState.isFocusActive ? `${islandState.focusRemainingFormatted} • ${islandState.focusSession.label}` : 'Lock in & Pomodoro'}
                        {:else if modKey === 'prayer'}
                          {islandState.nextPrayer ? `${islandState.nextPrayer.name} ${islandState.nextPrayer.time}` : 'Daily Schedule'}
                        {:else if modKey === 'passwords'}
                          {islandState.vaultStatus.unlocked ? `Unlocked (${islandState.vaultStatus.entry_count})` : islandState.vaultStatus.initialized ? 'Locked' : 'Setup Vault'}
                        {/if}
                      </span>
                    </div>

                    {#if modKey === 'media' && islandState.isPlaying}
                      <AudioEqualizer size="sm" isPlaying={true} />
                    {:else if modKey === 'agent'}
                      <span class="sidebar-status-dot state-{agent.state}"></span>
                    {:else if modKey === 'git' && islandState.gitDirtyCount > 0}
                      <span class="sidebar-badge git-dirty-badge">*{islandState.gitDirtyCount}</span>
                    {:else if modKey === 'ports' && islandState.webPortsCount > 0}
                      <span class="sidebar-badge">{islandState.webPortsCount}</span>
                    {:else if modKey === 'docker' && islandState.runningDockerCount > 0}
                      <span class="sidebar-badge">{islandState.runningDockerCount}</span>
                    {:else if modKey === 'shelf' && shelfCount > 0}
                      <span class="sidebar-badge shelf-badge">{shelfCount}</span>
                    {:else if modKey === 'todo' && pendingTodosCount > 0}
                      <span class="sidebar-badge todo-badge">{pendingTodosCount}</span>
                    {:else if modKey === 'focus' && islandState.isFocusActive}
                      <span class="sidebar-badge focus-badge">{islandState.isFocusPaused ? 'PAUSED' : 'ACTIVE'}</span>
                    {:else if modKey === 'prayer' && islandState.isPrayerImminent}
                      <span class="sidebar-badge prayer-imminent-badge">Soon</span>
                    {/if}
                  </button>
                  <button
                    type="button"
                    class="nav-pin-btn"
                    class:pinned={isPinned}
                    title={isPinned ? 'Unpin tab' : 'Pin tab to top'}
                    aria-label={isPinned ? 'Unpin tab' : 'Pin tab to top'}
                    onclick={(e) => { e.stopPropagation(); islandState.togglePinnedTab(modKey as ModuleKey); }}
                  >{isPinned ? '★' : '☆'}</button>
                  </div>
                    {/each}
                  {/if}
                {/each}

                <div class="sidebar-section-divider"></div>
                <div class="sidebar-cat-label">SYSTEM</div>

                <button
                  type="button"
                  class="nav-tab-btn"
                  class:active={activePanelMode === 'system' || activePanelMode === 'expanded'}
                  onclick={(e) => openRailModule(e, 'system')}
                >
                  <div class="tab-icon-pill">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <rect x="2" y="2" width="20" height="8" rx="2"></rect>
                      <rect x="2" y="14" width="20" height="8" rx="2"></rect>
                      <line x1="6" y1="6" x2="6.01" y2="6"></line>
                      <line x1="6" y1="18" x2="6.01" y2="18"></line>
                    </svg>
                  </div>
                  <div class="tab-content">
                    <span class="tab-title">System Monitor</span>
                    <span class="tab-sub tabular-nums">CPU {telemetry?.cpu_percent.toFixed(0) || 0}% • RAM {telemetry?.mem_percent.toFixed(0) || 0}%</span>
                  </div>
                </button>

                <button
                  type="button"
                  class="nav-tab-btn"
                  class:active={activePanelMode === 'settings'}
                  onclick={(e) => openRailModule(e, 'settings')}
                >
                  <div class="tab-icon-pill">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="12" cy="12" r="3"></circle>
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                    </svg>
                  </div>
                  <div class="tab-content">
                    <span class="tab-title">Settings</span>
                    <span class="tab-sub">Theme: {settings.theme || 'dark'}</span>
                  </div>
                </button>
              </nav>

              {#if telemetry}
                <div class="sidebar-footer">
                  <div class="footer-telemetry-row">
                    <div class="telemetry-chip">
                      <span class="chip-label">CPU</span>
                      <span class="chip-val">{telemetry.cpu_percent.toFixed(0)}%</span>
                    </div>
                    <div class="telemetry-chip">
                      <span class="chip-label">RAM</span>
                      <span class="chip-val">{telemetry.mem_percent.toFixed(0)}%</span>
                    </div>
                    {#if telemetry.battery}
                      <div class="telemetry-chip" class:low-battery={islandState.isBatteryLow}>
                        <span class="chip-label">{telemetry.battery.is_charging ? '⚡' : '🔋'}</span>
                        <span class="chip-val">{telemetry.battery.percent.toFixed(0)}%</span>
                      </div>
                    {/if}
                  </div>
                </div>
              {/if}
            </aside>

            <!-- Right Detail Pane -->
            <main class="dashboard-detail-pane">
              {#key activePanelMode}
                <div class="detail-panel-stage">
                  {#if activePanelMode === 'media'}
                    <MediaPreview />
                  {:else if activePanelMode === 'agent'}
                    <AgentPreview />
                  {:else if activePanelMode === 'system' || activePanelMode === 'expanded'}
                    <SystemPreview />
                  {:else if activePanelMode === 'settings'}
                    <SettingsPreview />
                  {:else if activePanelMode === 'git'}
                    <GitPreview />
                  {:else if activePanelMode === 'editor'}
                    <EditorPreview />
                  {:else if activePanelMode === 'ports'}
                    <PortsPreview />
                  {:else if activePanelMode === 'docker'}
                    <DockerPreview />
                  {:else if activePanelMode === 'hardware'}
                    <HardwarePreview />
                  {:else if activePanelMode === 'clipboard'}
                    <ClipboardPreview />
                  {:else if activePanelMode === 'shelf'}
                    <DropShelfPreview />
                  {:else if activePanelMode === 'todo'}
                    <TodoPreview />
                  {:else if activePanelMode === 'focus'}
                    <FocusPreview />
                  {:else if activePanelMode === 'prayer'}
                    <PrayerPreview />
                  {:else if activePanelMode === 'passwords'}
                    <PasswordsPreview />
                  {/if}
                </div>
              {/key}
            </main>
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .island-surface {
    position: relative;
    background: var(--island-bg, #000000);
    border: 1px solid var(--island-border, rgba(255, 255, 255, 0.14));
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    cursor: default;
    color: var(--island-text-primary, #ffffff);
    text-align: left;
    transform: translateZ(0);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    appearance: none;
    -webkit-appearance: none;
    box-shadow: var(--island-glow, none);
    transition: width 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                height 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                min-height 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                border-radius 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                padding 0.22s cubic-bezier(0.16, 1, 0.3, 1),
                box-shadow 0.25s ease,
                background-color 0.25s ease,
                border-color 0.2s ease,
                color 0.2s ease;
  }

  .island-surface.is-expanding,
  .island-surface.is-collapsing {
    will-change: width, height, border-radius;
  }

  .island-surface.is-collapsing {
    transition: width 0.26s cubic-bezier(0.22, 1, 0.36, 1),
                height 0.26s cubic-bezier(0.22, 1, 0.36, 1),
                min-height 0.26s cubic-bezier(0.22, 1, 0.36, 1),
                border-radius 0.26s cubic-bezier(0.22, 1, 0.36, 1),
                padding 0.2s cubic-bezier(0.22, 1, 0.36, 1),
                box-shadow 0.22s ease,
                background-color 0.22s ease,
                border-color 0.2s ease,
                color 0.2s ease;
  }

  .island-surface.compact {
    border-radius: 9999px;
    padding: 0 12px;
    justify-content: center;
    cursor: pointer;
    font-family: inherit;
    background: var(--island-bg, #000000);
    box-shadow: var(--island-specular, inset 0 1px 0 rgba(255, 255, 255, 0.08)), var(--island-glow, none);
  }

  .island-surface.compact.media-active {
    border-color: rgba(16, 185, 129, 0.35);
  }

  .island-surface.compact.focus-active {
    border-color: rgba(245, 158, 11, 0.42);
  }

  .island-surface.compact.agent-active {
    border-color: rgba(99, 102, 241, 0.42);
  }

  .island-surface.compact.review-active {
    border-color: rgba(245, 158, 11, 0.8);
    animation: reviewBorderPulse 1.6s ease-in-out infinite;
  }

  @keyframes reviewBorderPulse {
    0%, 100% {
      border-color: rgba(245, 158, 11, 0.65);
      box-shadow: var(--island-specular, inset 0 1px 0 rgba(255, 255, 255, 0.08)), 0 0 14px rgba(245, 158, 11, 0.25);
    }
    50% {
      border-color: rgba(251, 191, 36, 0.95);
      box-shadow: var(--island-specular, inset 0 1px 0 rgba(255, 255, 255, 0.08)), 0 0 22px rgba(245, 158, 11, 0.5);
    }
  }

  .island-surface.compact:hover {
    border-color: var(--island-border-hover, rgba(255, 255, 255, 0.28));
    transform: translateZ(0) scale(1.02);
  }

  .island-surface.compact:active {
    transform: translateZ(0) scale(0.97);
    transition-duration: 0.1s;
  }

  .island-surface.expanded,
  .island-surface.agent,
  .island-surface.media,
  .island-surface.system,
  .island-surface.settings,
  .island-surface.git,
  .island-surface.editor,
  .island-surface.ports,
  .island-surface.docker,
  .island-surface.hardware,
  .island-surface.clipboard,
  .island-surface.shelf,
  .island-surface:not(.compact):not(.notification) {
    border-radius: 18px;
    padding: 0;
    box-shadow: var(--island-specular, inset 0 1px 0 rgba(255, 255, 255, 0.09)), var(--island-shadow, 0 8px 32px rgba(0, 0, 0, 0.75));
    justify-content: flex-start;
  }

  .island-surface.surface-drag-over {
    border-color: #3b82f6 !important;
    box-shadow: 0 0 24px rgba(59, 130, 246, 0.5) !important;
    transform: scale(1.02);
  }

  .island-surface.notification {
    border-radius: 18px;
    padding: 12px 20px;
    box-shadow: var(--island-shadow, 0 8px 24px rgba(0, 0, 0, 0.7));
    justify-content: flex-start;
  }

  /* Content Transition Wrappers */
  .compact-pill-wrapper {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-sizing: border-box;
    opacity: 1;
    cursor: pointer;
  }

  .compact-pill-wrapper.is-collapsing {
    opacity: 0;
    animation: pillPopLively 0.2s cubic-bezier(0.16, 1, 0.3, 1) 0.08s forwards;
  }

  .compact-pill-wrapper.is-expanding {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 52px;
    padding: 0 14px;
    opacity: 0;
    transform: scale(0.96);
    pointer-events: none;
    transition: opacity 0.09s ease-out, transform 0.1s ease-out;
  }

  .pill-ring-wrap {
    position: relative;
    width: 20px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .pill-ring-svg {
    position: absolute;
    inset: 0;
    transform: rotate(-90deg);
  }

  .pill-ring-track {
    fill: none;
    stroke: rgba(245, 158, 11, 0.2);
    stroke-width: 2;
  }

  .pill-ring-fill {
    fill: none;
    stroke: #f59e0b;
    stroke-width: 2;
    stroke-linecap: round;
    transition: stroke-dashoffset 0.5s linear;
  }

  .pill-ring-wrap .focus-flame-icon {
    font-size: 10px;
    line-height: 1;
  }

  .expanded-panel-wrapper {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
  }

  .expanded-panel-wrapper.is-expanding {
    transform-origin: top center;
    animation: panelExpandLively 0.22s cubic-bezier(0.16, 1, 0.3, 1) 0.03s both;
  }

  .expanded-panel-wrapper.is-expanding .dashboard-topbar {
    animation: staggerTopbarIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) 0.04s both;
  }

  .expanded-panel-wrapper.is-expanding .dashboard-sidebar {
    animation: staggerSidebarIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) 0.06s both;
  }

  .expanded-panel-wrapper.is-expanding .dashboard-detail-pane {
    animation: staggerDetailIn 0.24s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both;
  }

  .expanded-panel-wrapper.is-collapsing {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    transform-origin: top center;
    pointer-events: none;
    opacity: 0;
    transform: scale(0.94) translateY(-8px);
    transition: opacity 0.13s ease-out, transform 0.15s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .detail-panel-stage {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    animation: panelSwitchIn 0.18s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes pillFadeInNormal {
    0% {
      opacity: 0;
      transform: scale(0.95);
    }
    100% {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes pillPopLively {
    0% {
      opacity: 0;
      transform: scale(0.9);
    }
    65% {
      opacity: 1;
      transform: scale(1.03);
    }
    100% {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes panelExpandLively {
    0% {
      opacity: 0;
      transform: scale(0.96) translateY(-4px);
    }
    100% {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }

  @keyframes staggerTopbarIn {
    0% {
      opacity: 0;
      transform: translateY(-5px);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes staggerSidebarIn {
    0% {
      opacity: 0;
      transform: translateX(-8px);
    }
    100% {
      opacity: 1;
      transform: translateX(0);
    }
  }

  @keyframes staggerDetailIn {
    0% {
      opacity: 0;
      transform: translateY(8px) scale(0.985);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes panelSwitchIn {
    0% {
      opacity: 0;
      transform: translateY(6px) scale(0.99);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  /* Compact Pill Layout */
  .pill-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex: 1;
    min-width: 0;
    height: 100%;
    gap: 8px;
  }

  .pill-media-main-btn {
    background: none;
    border: none;
    color: inherit;
    font-family: inherit;
    padding: 0;
    margin: 0;
    cursor: pointer;
    display: flex;
    align-items: center;
    flex: 1;
    overflow: hidden;
    text-align: left;
  }

  .pill-left {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 0;
    overflow: hidden;
  }

  .status-dot-pulse {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--island-green, #10b981);
    box-shadow: 0 0 8px rgba(16, 185, 129, 0.7);
    animation: statusPulse 2s infinite ease-in-out;
    flex-shrink: 0;
  }

  @keyframes statusPulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.6; transform: scale(0.85); }
  }

  .pill-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--island-text-primary, #ffffff);
    letter-spacing: -0.01em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pill-right {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .pill-badge {
    font-size: 10px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.08);
    color: var(--island-text-secondary, #9ca3af);
    white-space: nowrap;
  }

  .pill-badge-alert {
    background: rgba(239, 68, 68, 0.25);
    color: #fca5a5;
    font-weight: 600;
  }

  .pill-badge-mic-muted {
    background: rgba(239, 68, 68, 0.25);
    border: 1px solid rgba(239, 68, 68, 0.5);
    color: #fca5a5;
    font-weight: 600;
    box-shadow: 0 0 10px rgba(239, 68, 68, 0.4);
    margin-right: 4px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .mic-dot-pulse {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #ef4444;
    box-shadow: 0 0 6px #ef4444;
    animation: statusPulse 1.4s infinite ease-in-out;
  }

  .pill-badge-shelf {
    background: rgba(59, 130, 246, 0.2);
    border: 1px solid rgba(59, 130, 246, 0.4);
    color: #93c5fd;
    font-weight: 600;
    margin-right: 4px;
  }

  .pill-badge-todo {
    background: rgba(16, 185, 129, 0.2);
    border: 1px solid rgba(16, 185, 129, 0.4);
    color: #6ee7b7;
    font-weight: 600;
    margin-right: 4px;
  }

  .pill-badge-media {
    background: rgba(168, 85, 247, 0.2);
    border: 1px solid rgba(168, 85, 247, 0.4);
    color: #c084fc;
    font-weight: 600;
  }

  .pill-badge-focus {
    background: rgba(245, 158, 11, 0.2);
    border: 1px solid rgba(245, 158, 11, 0.45);
    color: #fbbf24;
    font-weight: 600;
  }

  /* Meeting Pill Capsule Styles */
  .meeting-pill {
    cursor: pointer;
  }

  .meeting-icon-bubble {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.15);
    flex-shrink: 0;
  }

  .meeting-icon-bubble.mic-active {
    box-shadow: 0 0 10px rgba(16, 185, 129, 0.5);
    border-color: rgba(16, 185, 129, 0.6);
  }

  .meeting-platform-icon {
    font-size: 12px;
    line-height: 1;
  }

  .meeting-mic-dot {
    position: absolute;
    bottom: -1px;
    right: -1px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    border: 1px solid #000;
  }

  .meeting-mic-dot.active {
    background: #10b981;
    box-shadow: 0 0 6px #10b981;
    animation: statusPulse 1.2s infinite ease-in-out;
  }

  .meeting-mic-dot.muted {
    background: #ef4444;
    box-shadow: 0 0 4px #ef4444;
  }

  .meeting-title-text {
    font-weight: 700;
    color: #f8fafc;
    letter-spacing: -0.2px;
  }

  .meeting-sub-text {
    font-size: 10px;
    font-weight: 600;
    color: #a7f3d0;
    font-variant-numeric: tabular-nums;
  }

  .pill-badge-meeting {
    background: rgba(16, 185, 129, 0.2);
    border: 1px solid rgba(16, 185, 129, 0.5);
    color: #6ee7b7;
    font-weight: 700;
    font-size: 10px;
    letter-spacing: 0.3px;
  }

  .pill-badge-meeting.muted {
    background: rgba(239, 68, 68, 0.2);
    border-color: rgba(239, 68, 68, 0.5);
    color: #fca5a5;
  }

  .meeting-raise-app-btn {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.16);
    color: rgba(255, 255, 255, 0.85);
    font-size: 9px;
    font-weight: 600;
    padding: 2px 6px;
    border-radius: 9999px;
    cursor: pointer;
    margin-right: 4px;
    transition: all 0.15s ease;
  }

  .meeting-raise-app-btn:hover {
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
    border-color: rgba(255, 255, 255, 0.25);
  }

  .pill-badge-prayer-idle {
    background: rgba(20, 184, 166, 0.15);
    border: 1px solid rgba(45, 212, 191, 0.35);
    color: #5eead4;
    font-weight: 600;
    margin-right: 4px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .pill-badge-prayer-idle.imminent {
    background: rgba(245, 158, 11, 0.25);
    border-color: rgba(245, 158, 11, 0.6);
    color: #fcd34d;
    animation: flameBounce 1.5s infinite;
  }

  .pill-badge-prayer-imminent {
    background: rgba(20, 184, 166, 0.25);
    border: 1px solid rgba(45, 212, 191, 0.5);
    color: #5eead4;
    font-weight: 700;
  }

  .prayer-pill-glow-icon {
    font-size: 13px;
    display: inline-block;
    filter: drop-shadow(0 0 6px rgba(45, 212, 191, 0.6));
  }

  .prayer-imminent-badge {
    background: #f59e0b;
    color: #000;
    font-weight: 800;
    font-size: 9px;
    padding: 1px 5px;
    border-radius: 4px;
  }

  .focus-flame-icon {
    font-size: 13px;
    line-height: 1;
    display: inline-block;
  }

  .focus-flame-icon.pulsing {
    animation: flameBounce 1.5s infinite;
  }

  .focus-time-digits {
    font-size: 12.5px;
    font-weight: 700;
    color: #f59e0b;
    font-family: ui-monospace, SFMono-Regular, monospace;
    letter-spacing: -0.3px;
  }

  .focus-pill .focus-quote-text {
    font-size: 10px;
    color: #fbbf24;
    max-width: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-style: italic;
  }

  .focus-pill .pill-left {
    flex: 1;
    min-width: 0;
  }

  .focus-pill .pill-media-text {
    flex: 1;
    min-width: 0;
  }

  .focus-badge {
    background: rgba(245, 158, 11, 0.2);
    color: #fbbf24;
  }

  .focus-tab-icon {
    font-size: 14px;
  }

  .island-surface.focus-active {
    border-color: rgba(245, 158, 11, 0.55);
    box-shadow: 0 0 16px rgba(245, 158, 11, 0.35), 0 8px 24px rgba(0, 0, 0, 0.7);
    animation: flamePulse 2.5s ease-in-out infinite;
  }

  @keyframes flamePulse {
    0%, 100% {
      border-color: rgba(245, 158, 11, 0.45);
      box-shadow: 0 0 14px rgba(245, 158, 11, 0.25), 0 8px 24px rgba(0, 0, 0, 0.7);
    }
    50% {
      border-color: rgba(239, 68, 68, 0.7);
      box-shadow: 0 0 22px rgba(245, 158, 11, 0.55), 0 0 8px rgba(239, 68, 68, 0.4), 0 8px 24px rgba(0, 0, 0, 0.7);
    }
  }

  .pill-badge-sys {
    font-variant-numeric: tabular-nums;
    font-size: 9.5px;
    padding: 2px 7px;
  }

  .pill-badge-weather {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: rgba(255, 255, 255, 0.09);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: var(--island-text-primary, #ffffff);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    font-size: 10px;
    padding: 2px 7px;
    border-radius: 9999px;
  }

  .pill-weather-icon {
    font-size: 11px;
    line-height: 1;
  }

  .pill-media-text {
    display: flex;
    align-items: baseline;
    gap: 6px;
    overflow: hidden;
    white-space: nowrap;
  }

  .pill-track-title {
    font-size: 12px;
    font-weight: 600;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 150px;
  }

  .pill-track-artist {
    font-size: 10px;
    color: var(--island-text-secondary, #9ca3af);
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 90px;
  }

  .media-pill.has-lyric .pill-left {
    flex: 1;
    min-width: 0;
  }

  .media-pill.has-lyric .pill-media-text {
    flex: 1;
    min-width: 0;
    align-items: center;
  }

  .media-pill.has-lyric .pill-track-title {
    max-width: 95px;
    font-size: 11px;
    opacity: 0.78;
    flex-shrink: 0;
  }

  .pill-lyric-stack {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    gap: 1px;
  }

  .media-pill.has-lyric .pill-lyric-line {
    max-width: none;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.25;
    color: #93c5fd;
    font-style: italic;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pill-lyric-next {
    font-size: 9.5px;
    line-height: 1.2;
    color: var(--island-text-muted, #6b7280);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    opacity: 0.85;
  }

  .pill-quick-ctrl {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: none;
    background: rgba(255, 255, 255, 0.12);
    color: #ffffff;
    cursor: pointer;
    padding: 0;
    transition: background 0.15s ease, transform 0.1s ease;
  }

  .pill-quick-ctrl:hover {
    background: rgba(255, 255, 255, 0.24);
  }

  .pill-quick-ctrl:active {
    transform: scale(0.9);
  }

  /* Expanded Panel Layout */
  .panel-content {
    display: flex;
    flex-direction: column;
    width: 100%;
    max-height: 100%;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
    animation: fadeIn 0.2s ease-out;
  }

  .panel-content::-webkit-scrollbar {
    width: 4px;
  }

  .panel-content::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.15);
    border-radius: 4px;
  }

  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(-4px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .panel-description {
    margin: 0;
    font-size: 12px;
    color: var(--island-text-secondary, #9ca3af);
    line-height: 1.4;
  }

  .badge-row {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-wrap: wrap;
  }

  .status-tag {
    font-size: 10px;
    font-weight: 500;
    padding: 2px 7px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.06);
    color: var(--island-text-muted, #9ca3af);
    border: 1px solid rgba(255, 255, 255, 0.06);
  }

  .monitor-switch-tag,
  .position-switch-tag {
    background: rgba(59, 130, 246, 0.15);
    color: #93c5fd;
    border-color: rgba(59, 130, 246, 0.3);
    cursor: pointer;
    font-family: inherit;
    transition: background 0.15s ease, border-color 0.15s ease;
  }

  .monitor-switch-tag:hover,
  .position-switch-tag:hover {
    background: rgba(59, 130, 246, 0.25);
    border-color: rgba(59, 130, 246, 0.5);
    color: #ffffff;
  }

  .action-grid {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 2px;
  }

  .action-card-btn {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--island-card-bg, rgba(255, 255, 255, 0.05));
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    color: var(--island-text-primary, #ffffff);
    cursor: pointer;
    text-align: left;
    transition: background 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
  }

  .action-card-btn:hover {
    background: var(--island-card-hover, rgba(255, 255, 255, 0.09));
    border-color: var(--island-border-hover, rgba(255, 255, 255, 0.16));
  }

  .action-card-btn:active {
    transform: scale(0.99);
  }

  .card-icon {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .card-icon.agent-icon {
    background: linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%);
    color: #ffffff;
  }

  .card-icon.media-icon {
    background: linear-gradient(135deg, #10b981 0%, #06b6d4 100%);
    color: #ffffff;
  }

  .card-icon.system-icon {
    background: linear-gradient(135deg, #f59e0b 0%, #ef4444 100%);
    color: #ffffff;
  }

  .card-icon.settings-icon {
    background: linear-gradient(135deg, #64748b 0%, #475569 100%);
    color: #ffffff;
  }

  .card-icon.git-icon {
    background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
    color: #ffffff;
  }

  .card-icon.editor-icon {
    background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%);
    color: #ffffff;
  }

  .card-icon.ports-icon {
    background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
    color: #ffffff;
  }

  .card-icon.docker-icon {
    background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);
    color: #ffffff;
  }

  .card-icon.hardware-icon {
    background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
    color: #ffffff;
    font-size: 15px;
  }

  .card-icon.hardware-icon.muted-mic {
    background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
    box-shadow: 0 0 10px rgba(239, 68, 68, 0.4);
  }

  .card-icon.clipboard-icon {
    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
    color: #ffffff;
    font-size: 15px;
  }

  .card-icon.shelf-icon {
    background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
    color: #ffffff;
    font-size: 15px;
  }

  .editor-pill-icon {
    color: #06b6d4;
    flex-shrink: 0;
  }

  .pill-badge-editor {
    font-size: 10px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 9999px;
    background: rgba(6, 182, 212, 0.2);
    color: #67e8f9;
  }

  .git-pill-icon {
    color: #f97316;
    flex-shrink: 0;
  }

  .pill-badge-git {
    font-size: 10px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 9999px;
    background: rgba(249, 115, 22, 0.2);
    color: #fdba74;
  }

  .pill-badge-git-dirty {
    font-size: 10px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 9999px;
    background: rgba(245, 158, 11, 0.2);
    color: var(--island-amber, #f59e0b);
  }

  .pill-badge-git-clean {
    font-size: 10px;
    font-weight: 500;
    padding: 2px 7px;
    border-radius: 9999px;
    background: rgba(16, 185, 129, 0.15);
    color: var(--island-green, #10b981);
  }

  .card-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    overflow: hidden;
  }

  .card-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--island-text-primary, #ffffff);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .card-subtitle {
    font-size: 11px;
    color: var(--island-text-secondary, #9ca3af);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Utility tool row (Monitors & Notifications) */
  .tool-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    background: var(--island-card-bg, rgba(255, 255, 255, 0.03));
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.06));
    border-radius: 10px;
    gap: 8px;
  }

  .tool-label {
    font-size: 11px;
    color: var(--island-text-muted, #9ca3af);
    white-space: nowrap;
  }

  .tool-actions {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .action-chip-btn {
    padding: 3px 8px;
    font-size: 10px;
    font-weight: 500;
    border-radius: 6px;
    background: var(--island-card-bg, rgba(255, 255, 255, 0.08));
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }

  .action-chip-btn:hover {
    background: var(--island-card-hover, rgba(255, 255, 255, 0.16));
    border-color: var(--island-border-hover, rgba(255, 255, 255, 0.25));
    color: var(--island-text-primary, #ffffff);
  }

  .action-chip-btn.active {
    background: rgba(59, 130, 246, 0.25);
    color: #93c5fd;
    border: 1px solid rgba(59, 130, 246, 0.4);
  }

  .action-chip-btn.chip-success {
    background: rgba(16, 185, 129, 0.2);
    color: #34d399;
    border: 1px solid rgba(16, 185, 129, 0.4);
  }

  .action-chip-btn.chip-failed {
    background: rgba(239, 68, 68, 0.2);
    color: #fca5a5;
    border: 1px solid rgba(239, 68, 68, 0.4);
  }

  /* Active Developer Pills */
  .build-spinner {
    width: 11px;
    height: 11px;
    border: 2px solid rgba(255, 255, 255, 0.25);
    border-top-color: #3b82f6;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .agent-pill-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .agent-pill-dot.state-thinking {
    background: #c084fc;
    box-shadow: 0 0 8px rgba(192, 132, 252, 0.8);
    animation: statusPulse 1.2s infinite ease-in-out;
  }

  .agent-pill-dot.state-working {
    background: #60a5fa;
    box-shadow: 0 0 8px rgba(96, 165, 250, 0.8);
    animation: statusPulse 1.4s infinite ease-in-out;
  }

  .agent-pill-dot.state-review {
    background: #fbbf24;
    box-shadow: 0 0 8px rgba(251, 191, 36, 0.8);
    animation: statusPulse 1.6s infinite ease-in-out;
  }

  .pill-badge-build {
    background: rgba(59, 130, 246, 0.25);
    color: #93c5fd;
    font-weight: 600;
  }

  .pill-badge-agent {
    background: rgba(168, 85, 247, 0.25);
    color: #d8b4fe;
    font-weight: 600;
  }

  .pill-badge-review {
    background: rgba(245, 158, 11, 0.3);
    color: #fde68a;
    font-weight: 700;
  }

  /* Dashboard Container & Modern Glass Topbar */
  .dashboard-container {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: transparent;
    border-radius: inherit;
    position: relative;
    z-index: 1;
  }

  .dashboard-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 40px;
    padding: 0 14px;
    background: rgba(255, 255, 255, 0.03);
    border-bottom: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    flex-shrink: 0;
    user-select: none;
    -webkit-user-select: none;
  }

  .topbar-left {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .topbar-title {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--island-text-primary, #ffffff);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .topbar-chip-btn {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.1));
    border-radius: 6px;
    padding: 2px 6px;
    font-size: 10px;
    font-weight: 600;
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }

  .topbar-chip-btn:hover {
    background: rgba(255, 255, 255, 0.12);
    color: var(--island-text-primary, #ffffff);
    border-color: rgba(255, 255, 255, 0.25);
  }

  .topbar-right {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .topbar-weather-badge {
    display: flex;
    align-items: center;
    gap: 5px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid var(--island-border, rgba(255, 255, 255, 0.14));
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 11px;
    font-weight: 500;
    color: var(--island-text-primary, #ffffff);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .topbar-weather-badge:hover {
    background: rgba(255, 255, 255, 0.12);
    border-color: rgba(255, 255, 255, 0.25);
  }

  .weather-icon {
    font-size: 12px;
    line-height: 1;
  }

  .weather-temp {
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    color: var(--island-text-primary, #ffffff);
  }

  .topbar-mic-badge {
    display: flex;
    align-items: center;
    gap: 5px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid var(--island-border, rgba(255, 255, 255, 0.14));
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 11px;
    font-weight: 600;
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .topbar-mic-badge:hover {
    background: rgba(255, 255, 255, 0.12);
    color: var(--island-text-primary, #ffffff);
  }

  .topbar-mic-badge.muted {
    background: rgba(239, 68, 68, 0.18);
    border-color: rgba(239, 68, 68, 0.45);
    color: #fca5a5;
  }

  .mic-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .mic-dot.active {
    background: #10b981;
    box-shadow: 0 0 5px rgba(16, 185, 129, 0.6);
  }

  .mic-dot.muted-pulse {
    background: #ef4444;
    box-shadow: 0 0 6px #ef4444;
    animation: micPulse 1.6s infinite ease-in-out;
  }

  @keyframes micPulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(0.85); }
  }

  .topbar-icon-btn {
    background: transparent;
    border: none;
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    width: 28px;
    height: 28px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .topbar-icon-btn:hover {
    background: rgba(255, 255, 255, 0.12);
    color: var(--island-text-primary, #ffffff);
  }

  /* Dashboard Body Layout */
  .dashboard-body {
    display: flex;
    flex-direction: row;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  /* Modern Floating Glass Sidebar (236px) */
  .dashboard-sidebar {
    width: 236px;
    flex-shrink: 0;
    margin: 8px 0 8px 8px;
    border-radius: 14px;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    background: var(--island-rail-bg, rgba(255, 255, 255, 0.035));
    overflow: hidden;
    box-sizing: border-box;
  }

  .pill-cycle-btn {
    margin-left: 6px;
    margin-right: -12px;
    height: 100%;
    padding: 0 10px 0 7px;
    border: none;
    border-left: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 0 9999px 9999px 0;
    background: rgba(255, 255, 255, 0.06);
    color: var(--island-text-secondary, #9ca3af);
    font-size: 9px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .pill-cycle-btn:hover {
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
  }

  .pill-media-actions {
    display: inline-flex;
    align-items: center;
    height: 100%;
    gap: 0;
    padding: 0 2px;
    margin-right: -6px;
    border-radius: 0;
    background: rgba(255, 255, 255, 0.05);
    border-left: 1px solid rgba(255, 255, 255, 0.1);
  }

  .pill-media-actions.is-flush-right {
    margin-right: -12px;
    padding-right: 7px;
    border-radius: 0 9999px 9999px 0;
  }

  .pill-action-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 100%;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    transition: background 0.14s ease, color 0.14s ease, transform 0.1s ease;
  }

  .pill-action-btn:hover {
    background: rgba(255, 255, 255, 0.14);
    color: #ffffff;
  }

  .pill-action-btn:active {
    transform: scale(0.9);
  }

  .pill-action-btn.pill-action-play.is-playing {
    background: rgba(16, 185, 129, 0.22);
    color: #34d399;
  }

  .pill-action-btn.pill-action-play.is-playing:hover {
    background: rgba(16, 185, 129, 0.34);
    color: #6ee7b7;
  }

  .pill-action-btn.is-muted {
    color: #f87171;
  }

  .pill-action-btn.is-mic-live {
    color: #34d399;
  }

  .pill-action-btn.pill-action-focus-toggle.is-running {
    background: rgba(245, 158, 11, 0.2);
    color: #fbbf24;
  }

  .pill-action-btn.pill-action-focus-toggle.is-running:hover {
    background: rgba(245, 158, 11, 0.32);
    color: #fde68a;
  }

  .pill-action-btn.pill-action-text {
    width: 30px;
    font-size: 9.5px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .pill-action-btn.pill-action-stop:hover {
    background: rgba(239, 68, 68, 0.2);
    color: #f87171;
  }

  .pill-action-btn.pill-action-approve {
    color: #34d399;
    font-size: 11px;
    font-weight: 700;
  }

  .pill-action-btn.pill-action-approve:hover {
    background: rgba(16, 185, 129, 0.24);
    color: #6ee7b7;
  }

  .pill-volume-toast {
    font-size: 9.5px;
    font-weight: 700;
    color: #93c5fd;
    background: rgba(59, 130, 246, 0.18);
    border: 1px solid rgba(59, 130, 246, 0.3);
    border-radius: 9999px;
    padding: 1px 5px;
    margin-left: 2px;
    line-height: 1.25;
    white-space: nowrap;
  }

  .sidebar-cat-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 4px 8px 2px 8px;
    margin-top: 2px;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: var(--island-text-muted, #6b7280);
    cursor: pointer;
    text-align: left;
    transition: color 0.14s ease;
  }

  .sidebar-cat-header:hover {
    color: var(--island-text-secondary, #9ca3af);
  }

  .sidebar-cat-label {
    padding: 2px 8px;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: var(--island-text-muted, #6b7280);
  }

  .cat-chevron {
    font-size: 9px;
    transition: transform 0.15s ease;
  }

  .cat-chevron.collapsed {
    transform: rotate(-90deg);
  }

  .sidebar-nav {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    contain: layout style paint;
    will-change: scroll-position;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.12) transparent;
  }

  .sidebar-nav::-webkit-scrollbar {
    width: 3px;
  }

  .sidebar-nav::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.12);
    border-radius: 3px;
  }

  .nav-tab-btn {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    padding: 6px 8px;
    border-radius: 9px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--island-text-secondary, #9ca3af);
    cursor: pointer;
    text-align: left;
    transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.1s ease;
    position: relative;
    user-select: none;
    -webkit-user-select: none;
  }

  .nav-tab-btn:hover {
    background: rgba(255, 255, 255, 0.06);
    color: var(--island-text-primary, #ffffff);
  }

  .nav-tab-btn:active {
    transform: scale(0.985);
  }

  .nav-tab-btn.active {
    background: rgba(59, 130, 246, 0.14);
    border-color: rgba(59, 130, 246, 0.34);
    color: var(--island-text-primary, #ffffff);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }

  .nav-tab-btn.active .tab-icon-pill {
    background: rgba(59, 130, 246, 0.25);
    color: #93c5fd;
  }

  .tab-icon-pill {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.06);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    font-size: 13.5px;
    color: var(--island-text-secondary, #9ca3af);
    transition: background 0.15s ease, color 0.15s ease;
  }

  .tab-content {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
    overflow: hidden;
  }

  .tab-title {
    font-size: 12px;
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--island-text-primary, #ffffff);
  }

  .tab-sub {
    font-size: 10.5px;
    line-height: 1.2;
    color: var(--island-text-muted, #6b7280);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 1px;
  }

  .tab-badge-review {
    color: #f59e0b;
    font-weight: 700;
  }

  .sidebar-section-divider {
    height: 1px;
    background: var(--island-card-border, rgba(255, 255, 255, 0.08));
    margin: 5px 6px;
    flex-shrink: 0;
  }

  .sidebar-badge {
    background: rgba(255, 255, 255, 0.12);
    border-radius: 999px;
    font-size: 9px;
    font-weight: 700;
    padding: 1px 6px;
    color: var(--island-text-primary, #ffffff);
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
  }

  .git-dirty-badge { background: rgba(245, 158, 11, 0.22); color: #fcd34d; }
  .shelf-badge { background: rgba(59, 130, 246, 0.22); color: #93c5fd; }
  .todo-badge { background: rgba(16, 185, 129, 0.22); color: #6ee7b7; }
  .focus-badge { background: rgba(245, 158, 11, 0.22); color: #fcd34d; }
  .prayer-imminent-badge { background: rgba(16, 185, 129, 0.22); color: #6ee7b7; }

  .sidebar-status-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .sidebar-status-dot.state-idle { background: #6b7280; }
  .sidebar-status-dot.state-thinking { background: #3b82f6; box-shadow: 0 0 5px #3b82f6; }
  .sidebar-status-dot.state-working { background: #10b981; box-shadow: 0 0 5px #10b981; }
  .sidebar-status-dot.state-review { background: #f59e0b; box-shadow: 0 0 7px #f59e0b; animation: reviewPulse 1.2s infinite; }

  .sidebar-footer {
    padding: 6px 8px;
    border-top: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    background: rgba(0, 0, 0, 0.15);
    flex-shrink: 0;
  }

  .footer-telemetry-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 5px;
  }

  .telemetry-chip {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid var(--island-card-border, rgba(255, 255, 255, 0.08));
    border-radius: 7px;
    padding: 3px 2px;
    font-size: 9.5px;
  }

  .telemetry-chip.low-battery {
    background: rgba(239, 68, 68, 0.15);
    border-color: rgba(239, 68, 68, 0.4);
  }

  .chip-label {
    color: var(--island-text-muted, #6b7280);
    font-size: 8.5px;
    font-weight: 600;
  }

  .chip-val {
    color: var(--island-text-primary, #ffffff);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  /* Right Detail Pane */
  .dashboard-detail-pane {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 14px 18px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    contain: layout style paint;
    will-change: scroll-position;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.14) transparent;
  }

  .dashboard-detail-pane::-webkit-scrollbar {
    width: 4px;
  }

  .dashboard-detail-pane::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.15);
    border-radius: 4px;
  }

  .compact-pill-stage {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
    height: 100%;
    animation: pillStageIn 0.15s cubic-bezier(0.16, 1, 0.3, 1);
  }

  @keyframes pillStageIn {
    from { opacity: 0; transform: translateY(3px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .pill-mini-art {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    object-fit: cover;
    flex-shrink: 0;
    border: 1px solid rgba(255, 255, 255, 0.14);
  }

  .notif-bell-btn {
    position: relative;
  }

  .notif-unread-dot {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #f59e0b;
    box-shadow: 0 0 6px rgba(245, 158, 11, 0.8);
  }

  .notif-history-popover {
    position: absolute;
    top: 44px;
    right: 12px;
    width: 290px;
    max-height: 260px;
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px;
    border-radius: 12px;
    background: rgba(15, 23, 42, 0.96);
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.65);
  }

  .notif-history-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    font-weight: 700;
    color: #ffffff;
  }

  .notif-history-actions {
    display: flex;
    gap: 6px;
  }

  .notif-clear-btn {
    border: none;
    background: transparent;
    color: #9ca3af;
    font-size: 10px;
    cursor: pointer;
    padding: 2px 4px;
  }

  .notif-clear-btn:hover {
    color: #ffffff;
  }

  .notif-history-empty {
    margin: 6px 0;
    font-size: 10.5px;
    color: #9ca3af;
    text-align: center;
  }

  .notif-history-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    overflow-y: auto;
    max-height: 205px;
  }

  .notif-history-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(255, 255, 255, 0.04);
    text-align: left;
    cursor: pointer;
  }

  .notif-history-item:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .notif-history-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .notif-history-title {
    font-size: 10.5px;
    font-weight: 600;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .notif-history-time {
    font-size: 9px;
    color: #6b7280;
    flex-shrink: 0;
  }

  .notif-history-msg {
    font-size: 9.5px;
    color: #9ca3af;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sidebar-search-wrap {
    position: relative;
    padding: 8px 8px 4px 8px;
  }

  .sidebar-search-input {
    width: 100%;
    padding: 5px 22px 5px 8px;
    border-radius: 7px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.05);
    color: #ffffff;
    font-size: 10.5px;
    outline: none;
    box-sizing: border-box;
  }

  .sidebar-search-input:focus {
    border-color: rgba(59, 130, 246, 0.55);
    background: rgba(255, 255, 255, 0.08);
  }

  .sidebar-search-clear {
    position: absolute;
    right: 12px;
    top: 11px;
    border: none;
    background: transparent;
    color: #9ca3af;
    font-size: 12px;
    cursor: pointer;
    line-height: 1;
  }

  .nav-tab-row {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .nav-tab-row .nav-tab-btn {
    flex: 1;
    min-width: 0;
  }

  .nav-pin-btn {
    width: 18px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: #6b7280;
    font-size: 10px;
    cursor: pointer;
    opacity: 0;
    flex-shrink: 0;
    transition: opacity 0.14s ease, color 0.14s ease;
  }

  .nav-tab-row:hover .nav-pin-btn,
  .nav-pin-btn.pinned {
    opacity: 1;
  }

  .nav-pin-btn.pinned {
    color: #fbbf24;
  }

  .nav-pin-btn:hover {
    color: #ffffff;
  }
</style>
