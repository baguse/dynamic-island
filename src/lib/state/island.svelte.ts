import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import {
  DEFAULT_MODULE_ORDER,
  type IslandMode,
  type IslandDimensions,
  type MediaMetadata,
  type TrackLyrics,
  type LyricsSearchCandidate,
  type NotificationItem,
  type MonitorInfo,
  type SystemTelemetry,
  type AgentStatus,
  type AgentActivityEntry,
  type BuildStatus,
  type DevStatusPayload,
  type IslandSettings,
  type IslandTheme,
  type GitStatus,
  type EditorPresence,
  type PortInfo,
  type DockerContainerInfo,
  type AudioStatus,
  type AudioOutputDevice,
  type ClipboardData,
  type UpdateCheckResult,
  type ClipboardItem,
  type SnippetItem,
  type ShelfItem,
  type TodoItem,
  type TodoPriority,
  type FocusSession,
  type ModuleKey,
  type PillModuleKey,
  type AudioSpectrumData,
  type WeatherData,
  type SkyTheme,
  type SkyIntensity,
  type PrayerSchedule,
  type PrayerTimeItem,
  type NextPrayerInfo,
  type MeetingInfo,
  type CustomMascot,
  type SaveCustomMascotInput,
  type VaultEntry,
  type SaveVaultEntryInput,
  type VaultStatus,
  type PasswordGenOptions,
} from '../types';

export const FUNNY_FOCUS_QUOTES = [
  "🚫 No Reddit allowed. Seriously.",
  "🔥 Bro is actually locking in!",
  "🧠 Brain cells overclocked to 5.2GHz",
  "👀 Looking at Twitter? I see you.",
  "💀 If you Alt+Tab right now, you lose",
  "☕ Turning caffeine into questionable code",
  "🤫 Shh... Genius at work (allegedly)",
  "🦆 The Rubber Duck is monitoring you",
  "⏳ Suffering in progress... please wait",
  "🛑 404: Distractions Not Found",
  "🎯 In Monk Mode, mortals cannot reach you",
  "⚡ 99% Pure Focus • 1% Panic",
  "💻 Stop tweaking CSS and ship it",
  "🧘 Breathe in competence, breathe out bugs",
  "🚨 Procrastination police on patrol",
  "👾 Bug fixing speedrun (Any %)",
  "🏃 Sprinting through deadlines like Usain Bolt"
];

export const FUNNY_FOCUS_EXCUSES = [
  "Can't talk right now, currently refactoring the spacetime continuum.",
  "My rubber duck strictly advised against any context switching.",
  "In the middle of a delicate git rebase with destiny.",
  "Brain currently compiling at 100% capacity. ETA: whenever.",
  "Quantum focus state active. Observing me will collapse my progress.",
  "Busy preventing production from turning into a dumpster fire.",
  "Currently in Monk Mode. Ascending to a higher dimension of productivity.",
  "Fixing a bug that only exists when someone is looking at my screen.",
  "Under strict orders from my Dynamic Island mascot to ignore humans.",
  "Waiting for npm install to finish. It has been 84 years."
];

export const DEFAULT_SETTINGS: IslandSettings = {
  theme: 'dark',
  hover_expand_enabled: true,
  hover_delay_ms: 220,
  leave_delay_ms: 450,
  inactivity_timeout_s: 12,
  top_margin: 12.0,
  horizontal_position: 'center',
  x_offset: 0,
  show_system_in_pill: true,
  show_battery_alert: true,
  show_media_in_pill: true,
  show_build_in_pill: true,
  show_agent_in_pill: true,
  show_git_in_pill: true,
  show_editor_in_pill: true,
  show_ports_in_pill: true,
  show_docker_in_pill: true,
  show_mic_in_pill: true,
  show_shelf_in_pill: true,
  show_clipboard_in_pill: true,
  show_todo_in_pill: true,
  show_passwords_in_pill: true,
  show_focus_in_pill: true,
  show_prayer_in_pill: true,
  prayer_city: null,
  prayer_calculation_method: 'KEMENAG',
  prayer_asr_school: 'standard',
  prayer_notifications_enabled: true,
  prayer_pre_reminder_mins: 10,
  prayer_audio_mode: 'chime',
  module_order: [...DEFAULT_MODULE_ORDER],
  watched_repo_path: null,
  show_media_companion: true,
  media_companion_path: null,
  media_companion_style: 'vinyl',
  equalizer_style: 'bars',
  show_lyrics_in_media: true,
  show_lyrics_in_pill: true,
  ambient_sky_enabled: true,
  ambient_sky_theme: 'auto',
  ambient_sky_intensity: 'subtle',
  weather_city: null,
  mascot_enabled: true,
  mascot_type: 'cat',
  mascot_interactive: true,
  auto_check_updates: true,
  autostart_enabled: false,
  shortcuts: {
    toggle: 'Super+Shift+I',
    agent: 'Super+Shift+A',
    media: 'Super+Shift+M',
    git: 'Super+Shift+G',
    system: 'Super+Shift+S',
    clipboard: 'Super+Shift+C',
    editor: 'Super+Shift+E',
    docker: 'Super+Shift+D',
    ports: 'Super+Shift+P',
    todo: 'Super+Shift+T',
    focus: 'Super+Shift+F',
    prayer: 'Super+Shift+R',
    settings: 'Super+Shift+Comma',
  },
};

export const DASHBOARD_WIDTH = 800;
export const DASHBOARD_HEIGHT = 500;

export const BASE_DIMENSIONS: Record<IslandMode, IslandDimensions> = {
  idle: { width: 340, height: 52 },
  expanded: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  agent: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  media: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  notification: { width: 420, height: 96 },
  system: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  settings: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  git: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  editor: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  ports: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  docker: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  hardware: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  clipboard: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  shelf: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  todo: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  focus: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  prayer: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
  passwords: { width: DASHBOARD_WIDTH, height: DASHBOARD_HEIGHT },
};

class IslandStore {
  mode = $state<IslandMode>('idle');
  previousMode: IslandMode = 'idle';
  activePanel = $state<IslandMode | null>(null);
  lastActiveDashboardModule = $state<ModuleKey>('media');
  isSyncing = $state<boolean>(false);
  isExpanding = $state<boolean>(false);
  isCollapsing = $state<boolean>(false);
  private collapseAnimationTimer: ReturnType<typeof setTimeout> | null = null;
  private expandAnimationTimer: ReturnType<typeof setTimeout> | null = null;
  currentMedia = $state<MediaMetadata | null>(null);
  currentLyrics = $state<TrackLyrics | null>(null);
  isLyricsLoading = $state<boolean>(false);
  interpolatedMediaMs = $state<number>(0);
  lyricsOffsetMs = $state<number>(0);
  private lastLyricsTrackKey = '';
  private lyricsPosTimer: ReturnType<typeof setInterval> | null = null;
  private lastMediaAnchorTime = 0;
  private lastMediaAnchorPosMs = 0;
  private lastReportedMprisPosMs = -1;
  weather = $state<WeatherData | null>(null);
  isWeatherLoading = $state<boolean>(false);
  audioSpectrum = $state<AudioSpectrumData>({
    bands: [0, 0, 0, 0, 0],
    energy: 0,
  });
  activeNotification = $state<NotificationItem | null>(null);
  monitors = $state<MonitorInfo[]>([]);
  telemetry = $state<SystemTelemetry | null>(null);
  settings = $state<IslandSettings>({ ...DEFAULT_SETTINGS });
  updateStatus = $state<'idle' | 'checking' | 'available' | 'up-to-date' | 'error'>('idle');
  updateInfo = $state<UpdateCheckResult | null>(null);
  updateError = $state<string | null>(null);
  agent = $state<AgentStatus>({
    name: 'Antigravity Agent',
    state: 'idle',
    message: 'Ready for your next task',
    is_demo: false,
  });
  agentTimeline = $state<AgentActivityEntry[]>([]);
  agentStartedAt = $state<number | null>(null);
  agentElapsedSeconds = $state<number>(0);
  private agentElapsedTimer: ReturnType<typeof setInterval> | null = null;
  private agentActivityCounter = 0;
  build = $state<BuildStatus>({
    command: '',
    state: 'idle',
  });
  git = $state<GitStatus>({
    is_repo: false,
    repo_name: null,
    repo_path: null,
    branch: null,
    head_commit: null,
    staged_count: 0,
    unstaged_count: 0,
    untracked_count: 0,
    ahead: 0,
    behind: 0,
    changed_files: [],
    recent_commits: [],
  });
  editor = $state<EditorPresence | null>(null);
  ports = $state<PortInfo[]>([]);
  dockerContainers = $state<DockerContainerInfo[]>([]);
  audio = $state<AudioStatus | null>(null);
  clipboard = $state<ClipboardData>({ history: [], snippets: [] });
  shelf = $state<ShelfItem[]>([]);
  isDragOverShelf = $state<boolean>(false);
  todos = $state<TodoItem[]>([]);
  prayerSchedule = $state<PrayerSchedule | null>(null);
  isPrayerLoading = $state<boolean>(false);
  lastNotifiedPrayerKey = $state<string | null>(null);

  // Active Meeting / Call detection
  meeting = $state<MeetingInfo | null>(null);

  get isMeetingActive(): boolean {
    return this.meeting?.is_active ?? false;
  }

  get activeLyricIndex(): number {
    if (!this.currentLyrics?.synced || this.currentLyrics.lines.length === 0) {
      return -1;
    }
    const pos = Math.max(0, this.interpolatedMediaMs + this.lyricsOffsetMs);
    const lines = this.currentLyrics.lines;
    let lo = 0;
    let hi = lines.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].time_ms <= pos + 150) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }

  get activeLyricText(): string | null {
    const idx = this.activeLyricIndex;
    if (idx < 0 || !this.currentLyrics?.lines[idx]) return null;
    return this.currentLyrics.lines[idx].text;
  }

  get nextLyricText(): string | null {
    const idx = this.activeLyricIndex;
    if (idx < 0 || !this.currentLyrics?.lines[idx + 1]) return null;
    return this.currentLyrics.lines[idx + 1].text;
  }

  get meetingFormattedDuration(): string {
    if (!this.meeting || !this.meeting.elapsed_seconds) return '00:00';
    const totalSecs = this.meeting.elapsed_seconds;
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get nextPrayer(): NextPrayerInfo | null {
    return this.prayerSchedule?.next_prayer ?? null;
  }

  get nextPrayerCountdownFormatted(): string {
    return this.nextPrayer?.formatted_countdown ?? '--:--';
  }

  get nextPrayerSummary(): string {
    if (!this.nextPrayer) return 'Daily Schedule';
    return `${this.nextPrayer.label} at ${this.nextPrayer.time}`;
  }

  get isPrayerImminent(): boolean {
    if (!this.nextPrayer) return false;
    const preMins = this.settings.prayer_pre_reminder_mins ?? 10;
    const preSecs = preMins * 60;
    return this.nextPrayer.remaining_seconds > 0 && this.nextPrayer.remaining_seconds <= preSecs;
  }

  get webPortsCount(): number {
    return this.ports.filter((p) => p.category === 'web').length;
  }

  get runningDockerCount(): number {
    return this.dockerContainers.filter((c) => c.is_running).length;
  }

  get isMicMuted(): boolean {
    return this.audio?.mic_muted ?? false;
  }

  get shelfCount(): number {
    return this.shelf.length;
  }

  get pendingTodosCount(): number {
    return this.todos.filter((t) => !t.completed).length;
  }

  get totalTodosCount(): number {
    return this.todos.length;
  }

  get clipboardHistoryCount(): number {
    return this.clipboard.history.length;
  }

  // Hover & Inactivity Settings
  hoverExpandDelayMs = 220;    // Hover intent delay to expand
  leaveCollapseDelayMs = 450;  // Grace delay after mouse leaves panel
  autoCollapseDelayMs = 12000; // Inactivity fallback (12s)

  private hoverExpandTimeout: ReturnType<typeof setTimeout> | null = null;
  private leaveCollapseTimeout: ReturnType<typeof setTimeout> | null = null;
  private autoCollapseTimeout: ReturnType<typeof setTimeout> | null = null;
  private isHovered = false;
  private lastActivityTime = 0;

  get isCursorOverSurface(): boolean {
    if (this.isHovered) {
      return true;
    }
    if (typeof document !== 'undefined') {
      const el = document.querySelector('.island-surface');
      if (el?.matches(':hover')) {
        this.isHovered = true;
        return true;
      }
    }
    return false;
  }

  private unlistenMedia: UnlistenFn | null = null;
  private unlistenAudioSpectrum: UnlistenFn | null = null;
  private unlistenWeather: UnlistenFn | null = null;
  private unlistenNotification: UnlistenFn | null = null;
  private unlistenTelemetry: UnlistenFn | null = null;
  private unlistenAgent: UnlistenFn | null = null;
  private unlistenBuild: UnlistenFn | null = null;
  private unlistenGit: UnlistenFn | null = null;
  private unlistenEditor: UnlistenFn | null = null;
  private unlistenTrayToggle: UnlistenFn | null = null;
  private unlistenTrayCycle: UnlistenFn | null = null;
  private unlistenTraySettings: UnlistenFn | null = null;
  private unlistenShortcut: UnlistenFn | null = null;
  private unlistenAudio: UnlistenFn | null = null;
  private unlistenClipboard: UnlistenFn | null = null;
  private unlistenTodos: UnlistenFn | null = null;
  private unlistenPrayer: UnlistenFn | null = null;
  private unlistenPrayerAlert: UnlistenFn | null = null;
  private unlistenMeeting: UnlistenFn | null = null;
  private meetingTickerTimer: ReturnType<typeof setInterval> | null = null;
  private prayerTickerTimer: ReturnType<typeof setInterval> | null = null;
  private audioCtx: AudioContext | null = null;
  private unlistenSettings: UnlistenFn | null = null;
  private unlistenTrayReposition: UnlistenFn | null = null;
  private notificationTimeout: ReturnType<typeof setTimeout> | null = null;

  get isExpanded(): boolean {
    return this.mode !== 'idle' && !this.isCollapsing;
  }

  get hasActiveMedia(): boolean {
    return (
      this.currentMedia !== null &&
      (this.currentMedia.status === 'Playing' || this.currentMedia.status === 'Paused')
    );
  }

  get isPlaying(): boolean {
    return this.currentMedia?.status === 'Playing';
  }

  get hasActiveBuild(): boolean {
    return this.build.state === 'running';
  }

  get hasActiveAgent(): boolean {
    if (!this.settings.show_agent_in_pill) {
      return false;
    }
    return (
      this.agent.state === 'thinking' ||
      this.agent.state === 'working' ||
      this.agent.state === 'review'
    );
  }

  get hasActiveGit(): boolean {
    return this.git.is_repo && !!this.git.branch;
  }

  get gitDirtyCount(): number {
    return this.git.staged_count + this.git.unstaged_count + this.git.untracked_count;
  }

  get hasActiveEditor(): boolean {
    return (
      this.settings.show_editor_in_pill &&
      this.editor !== null &&
      this.editor.state !== 'idle' &&
      !!this.editor.file_name &&
      Date.now() - (this.editor.updated_at * 1000) < 300000
    );
  }

  get currentMonitorName(): string {
    return this.monitors.find((m) => m.is_current)?.name || 'Default';
  }

  get activeOutputDeviceName(): string {
    return this.audio?.outputs?.find((o) => o.is_active)?.name || 'Audio Output';
  }

  get isBatteryLow(): boolean {
    return !!(
      this.telemetry?.battery &&
      this.telemetry.battery.percent <= 20 &&
      !this.telemetry.battery.is_charging
    );
  }

  get dimensions(): IslandDimensions {
    return {
      width: this.targetWidth,
      height: this.targetHeight,
    };
  }

  get moduleOrder(): ModuleKey[] {
    const saved = this.settings.module_order || [];
    const knownKeys = DEFAULT_MODULE_ORDER as readonly string[];
    const result: ModuleKey[] = [];
    for (const key of saved) {
      if (knownKeys.includes(key) && !result.includes(key as ModuleKey)) {
        result.push(key as ModuleKey);
      }
    }
    for (const key of DEFAULT_MODULE_ORDER) {
      if (!result.includes(key)) {
        result.push(key);
      }
    }
    return result;
  }

  pinnedPillModule = $state<PillModuleKey | null>(null);

  get activePillModules(): PillModuleKey[] {
    const list: PillModuleKey[] = [];
    const pushUnique = (k: PillModuleKey) => {
      if (!list.includes(k)) list.push(k);
    };

    // Urgent approval-required AI Agent always takes top priority
    if (this.hasActiveAgent && this.agent.state === 'review') {
      pushUnique('agent');
    }
    if (this.isMeetingActive) {
      pushUnique('meeting');
    }
    if (this.isFocusActive && this.settings.show_focus_in_pill !== false) {
      pushUnique('focus');
    }
    for (const key of this.moduleOrder) {
      if (key === 'build' && this.hasActiveBuild && this.settings.show_build_in_pill) pushUnique('build');
      if (key === 'agent' && this.hasActiveAgent) pushUnique('agent');
      if (key === 'media' && this.hasActiveMedia && this.settings.show_media_in_pill) pushUnique('media');
      if (key === 'git' && this.hasActiveGit && this.settings.show_git_in_pill) pushUnique('git');
      if (key === 'editor' && this.hasActiveEditor && this.settings.show_editor_in_pill) pushUnique('editor');
      if (key === 'prayer' && this.isPrayerImminent && this.settings.show_prayer_in_pill) pushUnique('prayer');
    }
    return list;
  }

  get activePillModule(): PillModuleKey | null {
    const list = this.activePillModules;
    if (list.length === 0) return null;
    if (this.pinnedPillModule && list.includes(this.pinnedPillModule)) {
      return this.pinnedPillModule;
    }
    return list[0];
  }

  async cycleActivePillModule(direction: 1 | -1 = 1) {
    this.cancelHoverExpand(900);
    const list = this.activePillModules;
    if (list.length <= 1) return;
    const current = this.activePillModule;
    const idx = current ? list.indexOf(current) : 0;
    const next = list[(idx + direction + list.length) % list.length];
    this.pinnedPillModule = next;
    await this.syncNativeWindow();
  }

  get targetWidth(): number {
    if (this.mode === 'idle' || this.isCollapsing) {
      const active = this.activePillModule;
      if (active === 'meeting') return 360;
      if (active === 'focus') return 440;
      if (active === 'agent') return this.agent.state === 'review' ? 380 : 340;
      if (active === 'editor') return 340;
      if (active === 'prayer') return 330;
      if (active === 'build') return 330;
      if (active === 'media') {
        const hasPillLyrics = !!(this.settings.show_lyrics_in_pill && this.isPlaying && this.currentLyrics?.synced && this.currentLyrics.lines.length > 0);
        return hasPillLyrics ? 640 : 360;
      }
      if (active === 'git') return 330;
      if (this.isMicMuted && this.settings.show_mic_in_pill) return 320;
      if (this.nextPrayer && this.settings.show_prayer_in_pill) return 330;
      if (this.shelfCount > 0 && this.settings.show_shelf_in_pill) return 320;
      if (this.pendingTodosCount > 0 && this.settings.show_todo_in_pill) return 320;
      return 310;
    }
    if (this.mode === 'notification') {
      const isReview = Boolean(
        this.activeNotification?.id?.startsWith('agent-review') || this.agent.state === 'review'
      );
      return isReview ? 470 : 420;
    }
    return DASHBOARD_WIDTH;
  }

  get targetHeight(): number {
    if (this.mode === 'idle' || this.isCollapsing) {
      return 52;
    }
    if (this.mode === 'notification') {
      return 96;
    }
    return DASHBOARD_HEIGHT;
  }

  async setMode(newMode: IslandMode) {
    if (this.mode === newMode && !this.isCollapsing) return;

    if (newMode === 'idle') {
      await this.collapse();
      return;
    }

    if (newMode !== 'notification') {
      this.lastActiveDashboardModule = (newMode === 'expanded' ? 'system' : newMode) as ModuleKey;
    }

    if (this.mode === 'idle') {
      await this.expandToMode(newMode);
      return;
    }

    // Switching between open dashboard modules (e.g. media -> agent)
    this.previousMode = this.mode;
    this.mode = newMode;
    this.activePanel = newMode;
    this.resetInactivityTimer();
    const neededWidth = this.targetWidth;
    const neededHeight = this.targetHeight;
    await this.syncNativeWindow(neededWidth, neededHeight + 14);
  }

  async expandToMode(targetMode: IslandMode) {
    if (this.collapseAnimationTimer) {
      clearTimeout(this.collapseAnimationTimer);
      this.collapseAnimationTimer = null;
    }

    this.clearHoverTimers();
    void this.refreshMonitors();

    // Set mode and trigger expand animation
    this.previousMode = this.mode;
    this.mode = targetMode;
    this.activePanel = targetMode;
    if (targetMode !== 'notification') {
      this.lastActiveDashboardModule = (targetMode === 'expanded' ? 'system' : targetMode) as ModuleKey;
    }
    this.isExpanding = true;
    this.isCollapsing = false;
    this.isHovered = this.isCursorOverSurface;
    this.resetInactivityTimer();

    // 1. Immediately expand the native window height and width so canvas is ready
    const neededWidth = this.targetWidth;
    const neededHeight = this.targetHeight;
    await this.syncNativeWindow(neededWidth, neededHeight + 14);

    if (this.expandAnimationTimer) clearTimeout(this.expandAnimationTimer);
    this.expandAnimationTimer = setTimeout(() => {
      this.isExpanding = false;
      this.expandAnimationTimer = null;
    }, 300);
  }

  async expand() {
    let targetMode: IslandMode;
    const activePill = this.activePillModule;
    if (this.hasActiveAgent && this.agent.state === 'review') {
      targetMode = 'agent';
    } else if (this.isMeetingActive) {
      targetMode = 'hardware';
    } else if (this.isFocusActive) {
      targetMode = 'focus';
    } else if (activePill === 'agent' || activePill === 'build') {
      targetMode = 'agent';
    } else if (activePill === 'media') {
      targetMode = 'media';
    } else if (activePill === 'git') {
      targetMode = 'git';
    } else if (activePill === 'editor') {
      targetMode = 'editor';
    } else if (activePill === 'prayer') {
      targetMode = 'prayer';
    } else if (this.lastActiveDashboardModule && this.lastActiveDashboardModule !== 'build') {
      targetMode = this.lastActiveDashboardModule as IslandMode;
    } else {
      targetMode = 'media';
    }
    await this.expandToMode(targetMode);
  }

  async openEditor() {
    await this.setMode('editor');
  }

  async updateAgentStatus(status: Partial<AgentStatus>) {
    this.resetInactivityTimer();
    const updated: AgentStatus = {
      ...this.agent,
      ...status,
    };
    try {
      await invoke('set_agent_status', { status: updated });
    } catch {
      this.agent = updated;
    }
  }

  // Watchdog timer for background builds
  private buildWatchdogTimer: ReturnType<typeof setTimeout> | null = null;

  private checkBuildWatchdog() {
    if (this.buildWatchdogTimer) {
      clearTimeout(this.buildWatchdogTimer);
      this.buildWatchdogTimer = null;
    }
    if (this.build.state === 'running') {
      const MAX_BUILD_DURATION_MS = 180_000; // 3 minutes auto-clear timeout
      let remaining = MAX_BUILD_DURATION_MS;
      if (this.build.started_at) {
        const elapsed = Date.now() - this.build.started_at;
        remaining = Math.max(1000, MAX_BUILD_DURATION_MS - elapsed);
      }
      this.buildWatchdogTimer = setTimeout(async () => {
        if (this.build.state === 'running') {
          console.log('[Dynamic Island] Auto-clearing stuck build after 3m timeout');
          await this.clearBuild();
        }
      }, remaining);
    }
  }

  async clearBuild() {
    if (this.buildWatchdogTimer) {
      clearTimeout(this.buildWatchdogTimer);
      this.buildWatchdogTimer = null;
    }
    const cleared: BuildStatus = {
      command: '',
      state: 'idle',
      duration_ms: null,
      message: 'Cleared by user/timeout',
      exit_code: null,
      started_at: null,
    };
    this.build = cleared;
    try {
      await invoke('set_build_status', { status: cleared });
    } catch (e) {
      console.debug('Failed to set build status:', e);
    }
    if (this.mode === 'idle') {
      await this.syncNativeWindow();
    }
  }

  async updateBuildStatus(status: Partial<BuildStatus>) {
    this.resetInactivityTimer();
    const updated: BuildStatus = {
      ...this.build,
      ...status,
    };
    try {
      await invoke('set_build_status', { status: updated });
    } catch {
      this.build = updated;
    }
    this.checkBuildWatchdog();
  }

  async approveAgentReview() {
    this.resetInactivityTimer();
    this.stopReviewCountdown();
    this.agent = {
      ...this.agent,
      state: 'working',
      message: 'Changes approved! Proceeding with task...',
      progress: 90,
    };
    try {
      await invoke('submit_review_decision', { decision: true });
    } catch (err) {
      console.debug('submit_review_decision error:', err);
    }
  }

  async rejectAgentReview() {
    this.resetInactivityTimer();
    this.stopReviewCountdown();
    this.agent = {
      ...this.agent,
      state: 'idle',
      message: 'Changes discarded by user.',
      progress: null,
      changed_files: null,
    };
    try {
      await invoke('submit_review_decision', { decision: false });
    } catch (err) {
      console.debug('submit_review_decision error:', err);
    }
  }

  async collapse() {
    if (this.mode === 'idle' || this.isCollapsing) return;

    this.clearHoverTimers();
    this.clearInactivityTimer();

    if (this.expandAnimationTimer) {
      clearTimeout(this.expandAnimationTimer);
      this.expandAnimationTimer = null;
    }

    // 1. Mark collapsing to initiate the smooth spring-back
    this.isCollapsing = true;
    this.isExpanding = false;
    this.previousMode = this.mode;

    if (this.collapseAnimationTimer) clearTimeout(this.collapseAnimationTimer);
    // 2. Keep native window open until spring animation completes, then lock to compact bounds
    this.collapseAnimationTimer = setTimeout(async () => {
      this.mode = 'idle';
      this.activePanel = null;
      this.isCollapsing = false;
      this.collapseAnimationTimer = null;
      await this.syncNativeWindow();
    }, 280);
  }

  async toggle() {
    if (this.mode === 'idle' || this.isCollapsing) {
      await this.expand();
    } else {
      await this.collapse();
    }
  }

  async openAgent() {
    if (!this.settings.show_agent_in_pill) return;
    await this.setMode('agent');
  }

  async openMedia() {
    await this.setMode('media');
  }

  async focusMeetingApp() {
    if (!this.meeting) return;
    try {
      await invoke('focus_meeting_app', {
        windowId: this.meeting.window_id || null,
        platform: this.meeting.platform,
      });
    } catch (err) {
      console.debug('Failed to focus meeting app:', err);
    }
  }

  async openSystem() {
    await this.refreshTelemetry();
    await this.setMode('system');
  }

  async openSettings() {
    await this.setMode('settings');
  }

  /** Open a named panel by mode string — used by global keyboard shortcuts. */
  async openPanel(panel: IslandMode) {
    switch (panel) {
      case 'agent':     await this.openAgent();    break;
      case 'media':     await this.openMedia();    break;
      case 'system':    await this.openSystem();   break;
      case 'git':       await this.openGit();      break;
      case 'ports':     await this.openPorts();    break;
      case 'docker':    await this.openDocker();   break;
      case 'settings':  await this.openSettings(); break;
      case 'clipboard': await this.setMode('clipboard'); break;
      case 'editor':    await this.setMode('editor');    break;
      case 'hardware':  await this.setMode('hardware');  break;
      case 'shelf':     await this.setMode('shelf');     break;
      case 'todo':      await this.openTodo();          break;
      case 'focus':     await this.openFocus();         break;
      case 'prayer':    await this.openPrayer();        break;
      case 'passwords': await this.openPasswords();     break;
      default:          await this.setMode(panel);       break;
    }
  }

  async openGit() {
    await this.refreshGitStatus();
    await this.setMode('git');
  }

  async openPorts() {
    await this.refreshPorts();
    await this.setMode('ports');
  }

  async openDocker() {
    await this.refreshDocker();
    await this.setMode('docker');
  }

  async refreshPorts() {
    try {
      const data = await invoke<PortInfo[]>('get_listening_ports');
      if (data) {
        this.ports = data;
      }
    } catch (err) {
      console.debug('Failed to fetch listening ports:', err);
    }
  }

  async killPortProcess(pid: number) {
    try {
      await invoke('kill_port_process', { pid });
      await this.refreshPorts();
    } catch (err) {
      console.error('Failed to kill process:', err);
    }
  }

  async refreshDocker() {
    try {
      const data = await invoke<DockerContainerInfo[]>('get_docker_containers');
      if (data) {
        this.dockerContainers = data;
      }
    } catch (err) {
      console.debug('Failed to fetch docker containers:', err);
    }
  }

  async restartDocker(id: string) {
    try {
      await invoke('docker_restart_container', { id });
      await this.refreshDocker();
    } catch (err) {
      console.error('Failed to restart container:', err);
    }
  }

  async stopDocker(id: string) {
    try {
      await invoke('docker_stop_container', { id });
      await this.refreshDocker();
    } catch (err) {
      console.error('Failed to stop container:', err);
    }
  }

  async startDocker(id: string) {
    try {
      await invoke('docker_start_container', { id });
      await this.refreshDocker();
    } catch (err) {
      console.error('Failed to start container:', err);
    }
  }

  async openBrowser(url: string) {
    try {
      await invoke('open_url_in_browser', { url });
    } catch (err) {
      console.error('Failed to open browser:', err);
    }
  }

  async refreshGitStatus() {
    try {
      const data = await invoke<GitStatus>('refresh_git_status', {
        path: this.settings.watched_repo_path || null,
      });
      if (data) {
        this.git = data;
      }
    } catch (err) {
      console.debug('refreshGitStatus note:', err);
    }
  }

  // --- Hardware & Audio Controls ---

  async openHardware() {
    await this.refreshAudio();
    await this.setMode('hardware');
  }

  async refreshAudio() {
    try {
      const status = await invoke<AudioStatus>('get_audio_status');
      if (status) {
        this.audio = status;
      }
    } catch (err) {
      console.debug('Failed to get audio status:', err);
    }
  }

  async toggleMicMute() {
    try {
      const muted = await invoke<boolean>('toggle_mic_mute');
      if (this.audio) {
        this.audio.mic_muted = muted;
      } else {
        await this.refreshAudio();
      }
    } catch (err) {
      console.error('Failed to toggle mic mute:', err);
    }
  }

  async setMicVolume(volume: number) {
    try {
      await invoke('set_mic_volume', { volume: Math.round(volume) });
      if (this.audio) {
        this.audio.mic_volume = Math.round(volume);
      }
    } catch (err) {
      console.error('Failed to set mic volume:', err);
    }
  }

  async setOutputVolume(volume: number) {
    try {
      await invoke('set_output_volume', { volume: Math.round(volume) });
      if (this.audio) {
        this.audio.output_volume = Math.round(volume);
      }
    } catch (err) {
      console.error('Failed to set output volume:', err);
    }
  }

  async toggleOutputMute() {
    try {
      const muted = await invoke<boolean>('toggle_output_mute');
      if (this.audio) {
        this.audio.output_muted = muted;
      }
    } catch (err) {
      console.error('Failed to toggle output mute:', err);
    }
  }

  async setAudioOutput(id: string) {
    try {
      await invoke('set_audio_output', { id });
      await this.refreshAudio();
    } catch (err) {
      console.error('Failed to set audio output:', err);
    }
  }

  // --- Quick Clipboard & Snippets ---

  async openClipboard() {
    await this.refreshClipboard();
    await this.setMode('clipboard');
  }

  async refreshClipboard() {
    try {
      const data = await invoke<ClipboardData>('get_clipboard_data');
      if (data) {
        this.clipboard = data;
      }
    } catch (err) {
      console.debug('Failed to get clipboard data:', err);
    }
  }

  async copyToClipboard(text: string): Promise<boolean> {
    try {
      await invoke('copy_to_clipboard', { content: text });
      await this.refreshClipboard();
      return true;
    } catch (err) {
      console.error('Failed to copy to clipboard:', err);
      return false;
    }
  }

  async addSnippet(title: string, content: string, category: string = 'General') {
    try {
      await invoke('add_snippet', { title, content, category });
      await this.refreshClipboard();
    } catch (err) {
      console.error('Failed to add snippet:', err);
    }
  }

  async deleteSnippet(id: string) {
    try {
      await invoke('delete_snippet', { id });
      await this.refreshClipboard();
    } catch (err) {
      console.error('Failed to delete snippet:', err);
    }
  }

  async deleteClipboardItem(id: string) {
    try {
      await invoke('delete_clipboard_item', { id });
      await this.refreshClipboard();
    } catch (err) {
      console.error('Failed to delete clipboard item:', err);
    }
  }

  async clearClipboardHistory() {
    try {
      await invoke('clear_clipboard_history');
      await this.refreshClipboard();
    } catch (err) {
      console.error('Failed to clear clipboard history:', err);
    }
  }

  // --- Desktop Drop Shelf ---

  async openShelf() {
    await this.refreshShelf();
    await this.setMode('shelf');
  }

  async refreshShelf() {
    try {
      const items = await invoke<ShelfItem[]>('get_shelf_items');
      if (items) {
        this.shelf = items;
      }
    } catch (err) {
      console.debug('Failed to get shelf items:', err);
    }
  }

  async addShelfPaths(paths: string[]) {
    try {
      const items = await invoke<ShelfItem[]>('add_shelf_paths', { paths });
      if (items) {
        this.shelf = items;
      }
    } catch (err) {
      console.error('Failed to add shelf paths:', err);
    }
  }

  async addShelfText(content: string, title?: string) {
    try {
      const item = await invoke<ShelfItem>('add_shelf_text', {
        content,
        title: title || null,
      });
      if (item) {
        await this.refreshShelf();
      }
    } catch (err) {
      console.error('Failed to add shelf text:', err);
    }
  }

  async removeShelfItem(id: string) {
    try {
      await invoke('remove_shelf_item', { id });
      await this.refreshShelf();
    } catch (err) {
      console.error('Failed to remove shelf item:', err);
    }
  }

  async clearShelf() {
    try {
      await invoke('clear_shelf');
      this.shelf = [];
    } catch (err) {
      console.error('Failed to clear shelf:', err);
    }
  }

  async openShelfItemInFolder(path: string) {
    try {
      await invoke('open_shelf_item_in_file_manager', { path });
    } catch (err) {
      console.error('Failed to open shelf item:', err);
    }
  }

  async copyShelfFileToFileManager(path: string): Promise<boolean> {
    try {
      await invoke('copy_shelf_file_to_file_manager', { path });
      return true;
    } catch (err) {
      console.error('Failed to copy shelf file for file manager:', err);
      return false;
    }
  }

  // --- Password Vault Module ---

  vaultStatus = $state<VaultStatus>({ initialized: false, unlocked: false, entry_count: 0 });
  vaultEntries = $state<VaultEntry[]>([]);

  async openPasswords() {
    await this.refreshVaultStatus();
    await this.setMode('passwords');
  }

  async refreshVaultStatus() {
    try {
      const st = await invoke<VaultStatus>('get_vault_status');
      this.vaultStatus = st;
      if (st.unlocked) {
        this.vaultEntries = await invoke<VaultEntry[]>('list_vault_entries');
      } else {
        this.vaultEntries = [];
      }
    } catch (err) {
      console.debug('get_vault_status note:', err);
    }
  }

  async setupVault(masterPassword: string) {
    const st = await invoke<VaultStatus>('setup_vault', { masterPassword });
    this.vaultStatus = st;
    this.vaultEntries = [];
    return st;
  }

  async unlockVault(masterPassword: string) {
    const entries = await invoke<VaultEntry[]>('unlock_vault', { masterPassword });
    this.vaultEntries = entries;
    this.vaultStatus = { initialized: true, unlocked: true, entry_count: entries.length };
    return entries;
  }

  async lockVault() {
    const st = await invoke<VaultStatus>('lock_vault');
    this.vaultStatus = st;
    this.vaultEntries = [];
    return st;
  }

  async saveVaultEntry(input: SaveVaultEntryInput) {
    const saved = await invoke<VaultEntry>('save_vault_entry', { input });
    const idx = this.vaultEntries.findIndex((e) => e.id === saved.id);
    if (idx >= 0) {
      const next = [...this.vaultEntries];
      next[idx] = saved;
      this.vaultEntries = next;
    } else {
      this.vaultEntries = [saved, ...this.vaultEntries];
    }
    this.vaultStatus = { ...this.vaultStatus, entry_count: this.vaultEntries.length };
    return saved;
  }

  async deleteVaultEntry(id: string) {
    await invoke('delete_vault_entry', { id });
    this.vaultEntries = this.vaultEntries.filter((e) => e.id !== id);
    this.vaultStatus = { ...this.vaultStatus, entry_count: this.vaultEntries.length };
  }

  async generateVaultPassword(opts: PasswordGenOptions): Promise<string> {
    return await invoke<string>('generate_vault_password', { opts });
  }

  async exportVaultEncrypted(exportPassword: string): Promise<string> {
    return await invoke<string>('export_vault_encrypted', { exportPassword });
  }

  async importVaultEncrypted(payload: string, importPassword: string, merge = true) {
    const entries = await invoke<VaultEntry[]>('import_vault_encrypted', {
      payload,
      importPassword,
      merge,
    });
    this.vaultEntries = entries;
    this.vaultStatus = { ...this.vaultStatus, entry_count: entries.length };
    return entries;
  }

  // --- To-Do Module ---

  async openTodo() {
    await this.refreshTodos();
    await this.setMode('todo');
  }

  async refreshTodos() {
    try {
      const items = await invoke<TodoItem[]>('get_todos');
      if (items) {
        this.todos = items;
      }
    } catch (err) {
      console.debug('Failed to get todos:', err);
    }
  }

  async addTodo(title: string, priority: TodoPriority = 'medium', dueDate?: string) {
    try {
      const item = await invoke<TodoItem>('add_todo', {
        title,
        priority,
        dueDate: dueDate || null,
      });
      if (item) {
        this.todos = [item, ...this.todos.filter((t) => t.id !== item.id)];
      }
      return item;
    } catch (err) {
      console.error('Failed to add todo:', err);
      throw err;
    }
  }

  async toggleTodo(id: string) {
    try {
      const item = await invoke<TodoItem>('toggle_todo', { id });
      if (item) {
        this.todos = this.todos.map((t) => (t.id === id ? item : t));
      }
      return item;
    } catch (err) {
      console.error('Failed to toggle todo:', err);
      throw err;
    }
  }

  async updateTodo(id: string, title?: string, priority?: TodoPriority, dueDate?: string | null) {
    try {
      const item = await invoke<TodoItem>('update_todo', {
        id,
        title: title || null,
        priority: priority || null,
        dueDate: dueDate !== undefined ? dueDate : null,
      });
      if (item) {
        this.todos = this.todos.map((t) => (t.id === id ? item : t));
      }
      return item;
    } catch (err) {
      console.error('Failed to update todo:', err);
      throw err;
    }
  }

  async deleteTodo(id: string) {
    try {
      await invoke('delete_todo', { id });
      this.todos = this.todos.filter((t) => t.id !== id);
    } catch (err) {
      console.error('Failed to delete todo:', err);
      throw err;
    }
  }

  async clearCompletedTodos() {
    try {
      const removed = await invoke<number>('clear_completed_todos');
      this.todos = this.todos.filter((t) => !t.completed);
      return removed;
    } catch (err) {
      console.error('Failed to clear completed todos:', err);
      throw err;
    }
  }

  async exportTodosToMarkdown(path?: string): Promise<string> {
    try {
      const outPath = await invoke<string>('export_todos_to_markdown', { path: path || null });
      return outPath;
    } catch (err) {
      console.error('Failed to export todos to markdown:', err);
      throw err;
    }
  }

  async syncTodosFromMarkdown(path?: string): Promise<TodoItem[]> {
    try {
      const items = await invoke<TodoItem[]>('sync_todos_from_markdown', { path: path || null });
      if (items) {
        this.todos = items;
      }
      return items;
    } catch (err) {
      console.error('Failed to sync todos from markdown:', err);
      throw err;
    }
  }

  // --- Focus Mode Module ---

  focusSession = $state<FocusSession>({
    isActive: false,
    isPaused: false,
    totalDurationSeconds: 25 * 60,
    remainingSeconds: 25 * 60,
    label: 'Locking In',
    presetMinutes: 25,
    startedAt: 0,
    completedCountToday: 0,
    totalMinutesToday: 0,
  });

  private focusTimer: ReturnType<typeof setInterval> | null = null;
  private unlistenFocus: UnlistenFn | null = null;

  get isFocusActive(): boolean {
    return this.focusSession.isActive;
  }

  get isFocusPaused(): boolean {
    return this.focusSession.isPaused;
  }

  get focusRemainingFormatted(): string {
    const mins = Math.floor(this.focusSession.remainingSeconds / 60);
    const secs = this.focusSession.remainingSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get focusProgress(): number {
    if (this.focusSession.totalDurationSeconds <= 0) return 0;
    const elapsed = this.focusSession.totalDurationSeconds - this.focusSession.remainingSeconds;
    return Math.min(100, Math.max(0, (elapsed / this.focusSession.totalDurationSeconds) * 100));
  }

  startFocus(minutes: number = 25, label?: string) {
    this.stopFocusInterval();
    const durationSec = Math.max(1, minutes) * 60;
    this.focusSession.isActive = true;
    this.focusSession.isPaused = false;
    this.focusSession.totalDurationSeconds = durationSec;
    this.focusSession.remainingSeconds = durationSec;
    this.focusSession.presetMinutes = minutes;
    this.focusSession.label = label || this.getRandomFocusTag();
    this.focusSession.startedAt = Date.now();
    this.lastActiveDashboardModule = 'focus';

    this.focusTimer = setInterval(() => {
      this.tickFocus();
    }, 1000);

    if (this.mode === 'idle') {
      this.syncNativeWindow();
    } else {
      this.collapse();
    }
  }

  pauseFocus() {
    this.focusSession.isPaused = true;
    this.stopFocusInterval();
  }

  resumeFocus() {
    if (!this.focusSession.isActive) return;
    this.focusSession.isPaused = false;
    this.stopFocusInterval();
    this.focusTimer = setInterval(() => {
      this.tickFocus();
    }, 1000);
  }

  stopFocus(giveUp = false) {
    this.stopFocusInterval();
    const wasActive = this.focusSession.isActive;
    this.focusSession.isActive = false;
    this.focusSession.isPaused = false;
    this.focusSession.remainingSeconds = this.focusSession.totalDurationSeconds;

    if (this.mode === 'idle') {
      this.syncNativeWindow();
    }

    if (giveUp && wasActive) {
      this.showNotification({
        id: `focus-giveup-${Date.now()}`,
        title: '💀 Focus Session Abandoned',
        message: 'The distractions won this round. Regroup and try again!',
        app_name: 'Focus Companion',
        duration_ms: 4500,
      });
    }
  }

  extendFocus(minutes: number = 5) {
    if (!this.focusSession.isActive) return;
    const addSec = minutes * 60;
    this.focusSession.remainingSeconds += addSec;
    this.focusSession.totalDurationSeconds += addSec;
  }

  private tickFocus() {
    if (!this.focusSession.isActive || this.focusSession.isPaused) return;
    if (this.focusSession.remainingSeconds > 1) {
      this.focusSession.remainingSeconds -= 1;
    } else {
      this.completeFocus();
    }
  }

  private completeFocus() {
    this.stopFocusInterval();
    const finishedMins = Math.round(this.focusSession.totalDurationSeconds / 60);
    this.focusSession.isActive = false;
    this.focusSession.isPaused = false;
    this.focusSession.remainingSeconds = 0;
    this.focusSession.completedCountToday += 1;
    this.focusSession.totalMinutesToday += finishedMins;
    this.saveFocusStatsToStorage();

    if (this.mode === 'idle') {
      this.syncNativeWindow();
    }

    this.showNotification({
      id: `focus-complete-${Date.now()}`,
      title: '🎉 Focus Session Survived!',
      message: `Completed ${finishedMins}m of pure locked-in focus. Touch grass & hydrate! 🌱`,
      app_name: 'Focus Companion',
      duration_ms: 6000,
    });
  }

  private stopFocusInterval() {
    if (this.focusTimer) {
      clearInterval(this.focusTimer);
      this.focusTimer = null;
    }
  }

  private getRandomFocusTag(): string {
    const tags = ['Locking In', 'Deep Work', 'Cooking Code', 'Monk Mode', 'Speedrun', 'Zero Distraction'];
    return tags[Math.floor(Math.random() * tags.length)];
  }

  getRandomExcuse(): string {
    return FUNNY_FOCUS_EXCUSES[Math.floor(Math.random() * FUNNY_FOCUS_EXCUSES.length)];
  }

  loadFocusStatsFromStorage() {
    try {
      if (typeof localStorage === 'undefined') return;
      const todayStr = new Date().toISOString().split('T')[0];
      const raw = localStorage.getItem(`dynamic-island-focus-${todayStr}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.focusSession.completedCountToday = parsed.count || 0;
        this.focusSession.totalMinutesToday = parsed.minutes || 0;
      }
    } catch (e) {
      console.debug('Failed to load focus stats:', e);
    }
  }

  saveFocusStatsToStorage() {
    try {
      if (typeof localStorage === 'undefined') return;
      const todayStr = new Date().toISOString().split('T')[0];
      localStorage.setItem(
        `dynamic-island-focus-${todayStr}`,
        JSON.stringify({
          count: this.focusSession.completedCountToday,
          minutes: this.focusSession.totalMinutesToday,
        })
      );
    } catch (e) {
      console.debug('Failed to save focus stats:', e);
    }
  }

  async openFocus() {
    await this.setMode('focus');
  }

  async updateSettings(partial: Partial<IslandSettings>) {
    this.settings = {
      ...this.settings,
      ...partial,
    };
    try {
      await invoke('save_settings', { settings: this.settings });
    } catch (err) {
      console.debug('save_settings note:', err);
    }
    if ('show_agent_in_pill' in partial && !partial.show_agent_in_pill) {
      if (this.mode === 'agent') {
        await this.collapse();
      }
      this.agent = {
        name: 'Antigravity Agent',
        state: 'idle',
        message: 'Ready for your next task',
        is_demo: false,
      };
      await this.syncNativeWindow();
    }
    if ('show_editor_in_pill' in partial && !partial.show_editor_in_pill) {
      if (this.mode === 'editor') {
        await this.collapse();
      }
      this.editor = null;
      await this.syncNativeWindow();
    }
    if ('show_lyrics_in_pill' in partial || 'show_lyrics_in_media' in partial) {
      if ((this.settings.show_lyrics_in_media || this.settings.show_lyrics_in_pill) && this.currentMedia) {
        this.fetchLyricsForTrack(this.currentMedia);
      }
      if (this.mode === 'idle') {
        await this.syncNativeWindow();
      }
    }
    if ('top_margin' in partial || 'horizontal_position' in partial || 'x_offset' in partial) {
      await this.syncNativeWindow();
    }
  }

  async resetSettings() {
    this.settings = { ...DEFAULT_SETTINGS };
    try {
      await invoke('save_settings', { settings: this.settings });
    } catch (err) {
      console.debug('resetSettings note:', err);
    }
    await this.syncNativeWindow();
  }

  async setModuleOrder(order: string[]) {
    await this.updateSettings({ module_order: order });
  }

  async moveModule(index: number, direction: -1 | 1) {
    const current = [...this.moduleOrder];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= current.length) return;
    const [moved] = current.splice(index, 1);
    current.splice(targetIndex, 0, moved);
    await this.setModuleOrder(current);
  }

  async resetModuleOrder() {
    await this.setModuleOrder([...DEFAULT_MODULE_ORDER]);
  }

  async refreshTelemetry() {
    try {
      const data = await invoke<SystemTelemetry>('get_system_telemetry');
      if (data) {
        this.telemetry = data;
      }
    } catch (err) {
      console.debug('refreshTelemetry note:', err);
    }
  }

  async openOverview() {
    await this.refreshMonitors();
    await this.setMode('expanded');
  }

  // --- Hover Expand & Lost Focus Minimization ---

  private suppressHoverExpandUntil = 0;

  private scheduleHoverExpand() {
    if (!this.settings.hover_expand_enabled || this.mode !== 'idle') return;
    if (Date.now() < this.suppressHoverExpandUntil) return;
    if (this.hoverExpandTimeout) {
      clearTimeout(this.hoverExpandTimeout);
    }
    this.hoverExpandTimeout = setTimeout(() => {
      if (this.mode === 'idle' && this.isCursorOverSurface && Date.now() >= this.suppressHoverExpandUntil) {
        this.expand();
      }
    }, this.settings.hover_delay_ms);
  }

  handleSurfacePointerEnter() {
    this.isHovered = true;
    if (this.leaveCollapseTimeout) {
      clearTimeout(this.leaveCollapseTimeout);
      this.leaveCollapseTimeout = null;
    }

    if (this.mode === 'idle') {
      this.scheduleHoverExpand();
    } else {
      this.resetInactivityTimer();
    }
  }

  handleSurfacePointerMove() {
    this.isHovered = true;
    if (this.leaveCollapseTimeout) {
      clearTimeout(this.leaveCollapseTimeout);
      this.leaveCollapseTimeout = null;
    }
    if (this.mode === 'idle') {
      this.scheduleHoverExpand();
      return;
    }
    const now = Date.now();
    if (now - this.lastActivityTime > 1000) {
      this.lastActivityTime = now;
      this.resetInactivityTimer();
    }
  }

  cancelHoverExpand(cooldownMs = 350) {
    if (cooldownMs > 0) {
      this.suppressHoverExpandUntil = Math.max(this.suppressHoverExpandUntil, Date.now() + cooldownMs);
    }
    if (this.hoverExpandTimeout) {
      clearTimeout(this.hoverExpandTimeout);
      this.hoverExpandTimeout = null;
    }
  }

  handleSurfacePointerLeave() {
    this.isHovered = false;
    if (this.hoverExpandTimeout) {
      clearTimeout(this.hoverExpandTimeout);
      this.hoverExpandTimeout = null;
    }

    if (this.mode === 'idle' || this.mode === 'notification') return;

    if (this.leaveCollapseTimeout) {
      clearTimeout(this.leaveCollapseTimeout);
    }

    this.leaveCollapseTimeout = setTimeout(() => {
      // Only collapse if cursor is truly not over the dynamic island area
      if (!this.isCursorOverSurface && this.mode !== 'idle' && this.mode !== 'notification') {
        this.collapse();
      }
    }, this.settings.leave_delay_ms);
  }

  handlePillHoverStart() {
    this.handleSurfacePointerEnter();
  }

  handlePillHoverEnd() {
    this.handleSurfacePointerLeave();
  }

  handlePanelPointerEnter() {
    this.handleSurfacePointerEnter();
  }

  handlePanelPointerLeave() {
    this.handleSurfacePointerLeave();
  }

  handleWindowBlur() {
    // When focus leaves the window, NEVER collapse if cursor is still over the island!
    if (this.isCursorOverSurface) {
      return;
    }
    if (this.mode !== 'idle' && this.mode !== 'notification') {
      this.collapse();
    }
  }

  handleUserActivity() {
    const now = Date.now();
    if (now - this.lastActivityTime < 500) {
      return;
    }
    this.lastActivityTime = now;
    this.resetInactivityTimer();
  }

  clearHoverTimers() {
    if (this.hoverExpandTimeout) {
      clearTimeout(this.hoverExpandTimeout);
      this.hoverExpandTimeout = null;
    }
    if (this.leaveCollapseTimeout) {
      clearTimeout(this.leaveCollapseTimeout);
      this.leaveCollapseTimeout = null;
    }
  }

  // --- Inactivity Timer ---

  resetInactivityTimer() {
    if (this.autoCollapseTimeout) {
      clearTimeout(this.autoCollapseTimeout);
      this.autoCollapseTimeout = null;
    }

    if (this.mode === 'idle' || this.mode === 'notification') {
      return;
    }

    this.autoCollapseTimeout = setTimeout(() => {
      if (this.mode === 'idle' || this.mode === 'notification') return;

      if (this.isCursorOverSurface) {
        // Cursor is still over the dynamic island area! Keep open and re-check after inactivity timeout
        this.resetInactivityTimer();
        return;
      }

      this.collapse();
    }, this.settings.inactivity_timeout_s * 1000);
  }

  clearInactivityTimer() {
    if (this.autoCollapseTimeout) {
      clearTimeout(this.autoCollapseTimeout);
      this.autoCollapseTimeout = null;
    }
  }

  // --- Notifications ---

  notificationHistory = $state<Array<NotificationItem & { receivedAt: string; read: boolean }>>([]);

  get unreadNotificationsCount(): number {
    return this.notificationHistory.filter((n) => !n.read).length;
  }

  markNotificationsRead() {
    this.notificationHistory = this.notificationHistory.map((n) => ({ ...n, read: true }));
  }

  clearNotificationHistory() {
    this.notificationHistory = [];
  }

  async showNotification(notif: NotificationItem) {
    const now = new Date();
    const receivedAt = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.notificationHistory = [
      { ...notif, receivedAt, read: false },
      ...this.notificationHistory.filter((n) => n.id !== notif.id),
    ].slice(0, 15);

    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
      this.notificationTimeout = null;
    }

    this.clearHoverTimers();
    this.clearInactivityTimer();

    if (this.mode !== 'notification') {
      this.previousMode = this.mode;
    }

    this.activeNotification = notif;
    await this.setMode('notification');

    const duration = notif.duration_ms || 4500;
    this.notificationTimeout = setTimeout(() => {
      this.dismissNotification();
    }, duration);
  }

  async dismissNotification() {
    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
      this.notificationTimeout = null;
    }

    this.activeNotification = null;
    const targetMode = this.previousMode === 'notification' ? 'idle' : this.previousMode;
    await this.setMode(targetMode);
  }

  async triggerTestNotification(type: 'message' | 'build' | 'system' = 'message') {
    let payload = {
      title: 'Slack Message',
      message: 'Elena: Pull request #42 is ready for review.',
      appName: 'Slack',
      icon: 'message',
      durationMs: 4500,
    };

    if (type === 'build') {
      payload = {
        title: 'Cargo Build Success',
        message: 'dynamic-island target built in 0.50s [OK]',
        appName: 'Terminal',
        icon: 'terminal',
        durationMs: 4000,
      };
    } else if (type === 'system') {
      payload = {
        title: 'Battery Alert',
        message: 'Battery charged to 80% (Conservation Mode)',
        appName: 'Power Management',
        icon: 'system',
        durationMs: 4000,
      };
    }

    try {
      await invoke('trigger_notification', {
        title: payload.title,
        message: payload.message,
        appName: payload.appName,
        icon: payload.icon,
        durationMs: payload.durationMs,
      });
    } catch (err) {
      this.showNotification({
        id: `notif-${Date.now()}`,
        title: payload.title,
        message: payload.message,
        app_name: payload.appName,
        icon: payload.icon,
        duration_ms: payload.durationMs,
      });
    }
  }

  get resolvedArtUrl(): string | null {
    const raw = this.currentMedia?.art_url?.trim();
    if (!raw) return null;
    if (raw.startsWith('file://')) {
      try {
        return convertFileSrc(decodeURIComponent(raw.slice(7)));
      } catch {
        return raw;
      }
    }
    return raw;
  }

  async togglePlayPause() {
    this.resetInactivityTimer();
    try {
      await invoke('media_play_pause');
      if (this.currentMedia) {
        this.currentMedia.status =
          this.currentMedia.status === 'Playing' ? 'Paused' : 'Playing';
      }
    } catch (err) {
      console.debug('media_play_pause failed:', err);
    }
  }

  async nextTrack() {
    this.resetInactivityTimer();
    try {
      await invoke('media_next');
    } catch (err) {
      console.debug('media_next failed:', err);
    }
  }

  async previousTrack() {
    this.resetInactivityTimer();
    try {
      await invoke('media_previous');
    } catch (err) {
      console.debug('media_previous failed:', err);
    }
  }

  async seekMedia(positionMs: number) {
    this.resetInactivityTimer();
    const clamped = Math.max(0, Math.round(positionMs));
    this.lastReportedMprisPosMs = clamped;
    this.lastMediaAnchorPosMs = clamped;
    this.lastMediaAnchorTime = Date.now();
    this.interpolatedMediaMs = clamped;
    if (this.currentMedia) {
      this.currentMedia = { ...this.currentMedia, position_ms: clamped };
    }
    try {
      await invoke('media_seek', { positionMs: clamped });
    } catch (err) {
      console.debug('media_seek failed:', err);
    }
  }

  async togglePinnedTab(key: ModuleKey) {
    const current = this.settings.pinned_tabs ?? [];
    const next = current.includes(key)
      ? current.filter((k) => k !== key)
      : [...current, key];
    await this.updateSettings({ pinned_tabs: next });
  }

  // --- Multi-Monitor Methods ---

  async refreshMonitors() {
    try {
      const list = await invoke<MonitorInfo[]>('get_available_monitors');
      if (list) {
        this.monitors = list;
      }
    } catch (err) {
      console.debug('get_available_monitors note:', err);
    }
  }

  async moveToMonitor(targetName: string) {
    this.resetInactivityTimer();
    const dim = this.dimensions;
    try {
      await invoke('move_island_to_monitor_by_name', {
        targetName,
        width: dim.width,
        height: dim.height,
        topMargin: this.settings.top_margin,
      });
      await this.refreshMonitors();
    } catch (err) {
      console.debug('move_island_to_monitor_by_name failed:', err);
    }
  }

  async cycleMonitor() {
    this.resetInactivityTimer();
    const dim = this.dimensions;
    try {
      await invoke('cycle_next_monitor', {
        width: dim.width,
        height: dim.height,
        topMargin: this.settings.top_margin,
      });
      await this.refreshMonitors();
    } catch (err) {
      console.debug('cycle_next_monitor failed:', err);
    }
  }

  async cyclePosition() {
    this.resetInactivityTimer();
    const dim = this.dimensions;
    try {
      const nextPos = await invoke<string>('cycle_horizontal_position', {
        width: dim.width,
        height: dim.height,
      });
      if (nextPos) {
        this.settings.horizontal_position = nextPos as any;
        this.settings.x_offset = 0;
      }
    } catch (err) {
      console.debug('cyclePosition note:', err);
    }
  }

  async setHorizontalPosition(position: 'left' | 'center' | 'right' | 'custom', xOffset: number = 0) {
    this.resetInactivityTimer();
    const dim = this.dimensions;
    try {
      await invoke('set_horizontal_position', {
        position,
        xOffset,
        width: dim.width,
        height: dim.height,
      });
      this.settings.horizontal_position = position;
      this.settings.x_offset = xOffset;
    } catch (err) {
      console.debug('setHorizontalPosition note:', err);
    }
  }

  async refreshWeather(city?: string, force = false): Promise<{ success: boolean; error?: string }> {
    this.isWeatherLoading = true;
    try {
      const data = await invoke<WeatherData>('fetch_weather', {
        city: city !== undefined ? city : (this.settings.weather_city ?? null),
        force,
      });
      if (data) {
        this.weather = data;
        return { success: true };
      }
      return { success: false, error: 'No data returned' };
    } catch (err: unknown) {
      console.debug('refreshWeather note:', err);
      const msg = typeof err === 'string' ? err : ((err as Error)?.message || 'Failed to fetch weather');
      return { success: false, error: msg };
    } finally {
      this.isWeatherLoading = false;
    }
  }

  async saveCustomPosition() {
    try {
      await invoke('save_custom_window_position');
    } catch (err) {
      console.debug('saveCustomPosition note:', err);
    }
  }

  async openPrayer() {
    await this.refreshPrayerSchedule();
    await this.setMode('prayer');
  }

  async refreshPrayerSchedule(force = false): Promise<{ success: boolean; error?: string }> {
    this.isPrayerLoading = true;
    try {
      const city = this.settings.prayer_city || this.settings.weather_city || null;
      const method = this.settings.prayer_calculation_method || 'KEMENAG';
      const asrSchool = this.settings.prayer_asr_school || 'standard';

      const data = await invoke<PrayerSchedule>('get_prayer_schedule', {
        city,
        method,
        asrSchool,
        force,
      });

      if (data) {
        this.prayerSchedule = data;
        return { success: true };
      }
      return { success: false, error: 'No data returned' };
    } catch (err: unknown) {
      console.debug('refreshPrayerSchedule note:', err);
      const msg = typeof err === 'string' ? err : ((err as Error)?.message || 'Failed to fetch prayer schedule');
      return { success: false, error: msg };
    } finally {
      this.isPrayerLoading = false;
    }
  }

  async playPrayerSound(mode?: string) {
    const selectedMode = mode || this.settings.prayer_audio_mode || 'chime';
    if (selectedMode === 'none' || selectedMode === 'system') {
      return;
    }

    try {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
        }
      }
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        try {
          await Promise.race([
            this.audioCtx.resume(),
            new Promise((resolve) => setTimeout(resolve, 150)),
          ]);
        } catch {
          return;
        }
      }
      if ((this.audioCtx.state as string) !== 'running') {
        // Avoid queueing chimes in a suspended AudioContext that would replay on a later click
        return;
      }

      const now = this.audioCtx.currentTime;

      if (selectedMode === 'beep') {
        const playBeep = (time: number, freq: number) => {
          if (!this.audioCtx) return;
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, time);
          gain.gain.setValueAtTime(0, time);
          gain.gain.linearRampToValueAtTime(0.2, time + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.start(time);
          osc.stop(time + 0.19);
        };
        playBeep(now, 880);
        playBeep(now + 0.22, 1174.66);
      } else if (selectedMode === 'adhan_takbeer') {
        const notes = [
          { f: 349.23, dur: 0.6, delay: 0 },
          { f: 440.0, dur: 0.7, delay: 0.65 },
          { f: 523.25, dur: 0.9, delay: 1.4 },
          { f: 440.0, dur: 1.1, delay: 2.35 },
        ];
        for (const n of notes) {
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(n.f, now + n.delay);
          gain.gain.setValueAtTime(0, now + n.delay);
          gain.gain.linearRampToValueAtTime(0.25, now + n.delay + 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + n.delay + n.dur);
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.start(now + n.delay);
          osc.stop(now + n.delay + n.dur + 0.05);
        }
      } else {
        // 'chime': polyphonic bell chime
        const freqs = [528, 660, 792, 1056];
        freqs.forEach((freq, idx) => {
          if (!this.audioCtx) return;
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.18);
          gain.gain.setValueAtTime(0, now + idx * 0.18);
          gain.gain.linearRampToValueAtTime(0.22, now + idx * 0.18 + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 1.6);
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.start(now + idx * 0.18);
          osc.stop(now + idx * 0.18 + 1.7);
        });
      }
    } catch (e) {
      console.debug('playPrayerSound note:', e);
    }
  }

  async testPrayerAlert(prayerName?: string) {
    const name = prayerName || this.nextPrayer?.name || 'Maghrib';
    try {
      await invoke('test_prayer_notification', { prayerName: name });
    } catch {
      // Fallback local notification
      this.showNotification({
        id: `prayer-${Date.now()}`,
        title: `🕌 Time for ${name}`,
        message: `Hayya 'ala-s-Salah. It is now time for ${name} prayer.`,
        app_name: 'Islamic Prayer Reminder',
        icon: 'mosque',
        duration_ms: 8000,
      });
    }
    this.playPrayerSound();
  }

  tickPrayerCountdown() {
    if (!this.prayerSchedule?.items) return;
    const now = Date.now();
    const obligatory = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

    let nextItem: PrayerTimeItem | null = null;
    let currentItem: PrayerTimeItem | null = null;

    for (const item of this.prayerSchedule.items) {
      const passed = item.timestamp <= now;
      item.isPassed = passed;
      item.is_passed = passed;
      if (passed && obligatory.includes(item.name)) {
        currentItem = item;
      }
      if (!passed && obligatory.includes(item.name) && !nextItem) {
        nextItem = item;
      }
    }

    for (const item of this.prayerSchedule.items) {
      const isNext = nextItem ? item.name === nextItem.name : false;
      const isCurrent = currentItem ? item.name === currentItem.name : false;
      item.isNext = isNext;
      item.is_next = isNext;
      item.isCurrent = isCurrent;
      item.is_current = isCurrent;
    }

    if (nextItem) {
      const remainingSecs = Math.max(0, Math.floor((nextItem.timestamp - now) / 1000));
      const hours = Math.floor(remainingSecs / 3600);
      const mins = Math.floor((remainingSecs % 3600) / 60);
      const secs = remainingSecs % 60;
      const formatted = hours > 0
        ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      this.prayerSchedule.next_prayer = {
        name: nextItem.name,
        arabic_name: nextItem.arabic_name || nextItem.arabicName || '',
        label: nextItem.label,
        time: nextItem.time,
        remaining_seconds: remainingSecs,
        formatted_countdown: formatted,
        hours,
        minutes: mins,
        seconds: secs,
      };

      // Check pre-reminder alert (within 2s window)
      const preMins = this.settings.prayer_pre_reminder_mins ?? 10;
      const preSecs = preMins * 60;
      const notifKey = `${nextItem.name}-${this.prayerSchedule.date_gregorian}`;

      if (preMins > 0 && remainingSecs <= preSecs && remainingSecs >= preSecs - 2 && this.lastNotifiedPrayerKey !== `pre-${notifKey}`) {
        this.lastNotifiedPrayerKey = `pre-${notifKey}`;
        if (this.settings.prayer_notifications_enabled) {
          invoke('trigger_notification', {
            title: `⏳ Upcoming: ${nextItem.label}`,
            message: `${nextItem.name} prayer will begin in ${preMins} minutes (${nextItem.time}).`,
            appName: 'Islamic Prayer Reminder',
            icon: 'mosque',
            durationMs: 7000,
          }).catch(() => {});
          this.playPrayerSound();
        }
      }
    } else {
      const fajrTime = this.prayerSchedule.times['Fajr'] || '04:15';
      this.prayerSchedule.next_prayer = {
        name: 'Fajr',
        arabic_name: 'الفجر',
        label: 'Fajr (Subuh)',
        time: fajrTime,
        remaining_seconds: 0,
        formatted_countdown: 'Tomorrow',
        hours: 0,
        minutes: 0,
        seconds: 0,
      };
    }

    if (currentItem) {
      this.prayerSchedule.current_prayer = {
        name: currentItem.name,
        label: currentItem.label,
        time: currentItem.time,
      };

      const diffSecs = Math.abs(Math.floor((now - currentItem.timestamp) / 1000));
      const notifKey = `${currentItem.name}-${this.prayerSchedule.date_gregorian}`;
      if (diffSecs <= 2 && this.lastNotifiedPrayerKey !== `exact-${notifKey}`) {
        this.lastNotifiedPrayerKey = `exact-${notifKey}`;
        if (this.settings.prayer_notifications_enabled) {
          invoke('trigger_notification', {
            title: `🕌 Time for ${currentItem.label}`,
            message: `Hayya 'ala-s-Salah. It is now time for ${currentItem.name} prayer (${currentItem.time}).`,
            appName: 'Islamic Prayer Reminder',
            icon: 'mosque',
            durationMs: 9000,
          }).catch(() => {});
          this.playPrayerSound();
        }
      }
    }
  }

  customMascots = $state<CustomMascot[]>([]);

  async loadCustomMascots() {
    try {
      const list = await invoke<CustomMascot[]>('list_custom_mascots');
      this.customMascots = Array.isArray(list) ? list : [];
    } catch (err) {
      console.debug('list_custom_mascots note:', err);
    }
  }

  async saveCustomMascot(input: SaveCustomMascotInput): Promise<CustomMascot> {
    const saved = await invoke<CustomMascot>('save_custom_mascot', { input });
    const idx = this.customMascots.findIndex((m) => m.id === saved.id);
    if (idx >= 0) {
      const next = [...this.customMascots];
      next[idx] = saved;
      this.customMascots = next;
    } else {
      this.customMascots = [...this.customMascots, saved];
    }
    await this.updateSettings({ mascot_type: `custom:${saved.id}` });
    return saved;
  }

  async deleteCustomMascot(id: string) {
    await invoke('delete_custom_mascot', { id });
    this.customMascots = this.customMascots.filter((m) => m.id !== id);
    if (this.settings.mascot_type === `custom:${id}`) {
      await this.updateSettings({ mascot_type: 'cat' });
    }
  }

  async checkForUpdates(options: { silent?: boolean } = {}): Promise<UpdateCheckResult | null> {
    if (this.updateStatus === 'checking') {
      return this.updateInfo;
    }

    this.updateStatus = 'checking';
    this.updateError = null;

    try {
      const result = await invoke<UpdateCheckResult>('check_for_updates');
      this.updateInfo = result;
      this.updateStatus = result.has_update ? 'available' : 'up-to-date';

      if (result.has_update && options.silent) {
        void this.showNotification({
          id: 'app-update-available',
          title: `Update available: v${result.latest_version}`,
          message: 'Open Settings → About to view the new GitHub release.',
          app_name: 'Dynamic Island',
          icon: '🏝️',
          duration_ms: 6000,
        });
      }

      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (options.silent) {
        this.updateStatus = 'idle';
      } else {
        this.updateStatus = 'error';
        this.updateError = msg;
      }
      return null;
    }
  }

  async initServices() {
    // 0. Load persistent settings from disk
    try {
      const saved = await invoke<IslandSettings>('get_settings');
      if (saved) {
        this.settings = saved;
      }
    } catch (err) {
      console.debug('Initial get_settings note:', err);
    }

    await this.loadCustomMascots();

    if (this.settings.auto_check_updates !== false) {
      setTimeout(() => {
        void this.checkForUpdates({ silent: true });
      }, 2500);
    }

    // 1. Initial media status
    try {
      const initial = await invoke<MediaMetadata | null>('get_media_status');
      if (initial) {
        this.handleMediaUpdate(initial);
        if (this.mode === 'idle') {
          await this.syncNativeWindow();
        }
      }
    } catch (err) {
      console.debug('Initial get_media_status note:', err);
    }

    // 2. Discover connected monitors
    await this.refreshMonitors();

    // 3. Listen for MPRIS changes
    try {
      this.unlistenMedia = await listen<MediaMetadata | null>(
        'media-status-change',
        async (event) => {
          const prevWidth = this.targetWidth;
          const wasActive = this.hasActiveMedia;
          this.handleMediaUpdate(event.payload);
          const nowActive = this.hasActiveMedia;
          const nextWidth = this.targetWidth;

          if (this.mode === 'idle' && (wasActive !== nowActive || prevWidth !== nextWidth)) {
            await this.syncNativeWindow();
          }
        }
      );
    } catch (err) {
      console.debug('Failed to register media listener:', err);
    }

    // 3b. Live PipeWire / PulseAudio spectrum listener
    try {
      this.unlistenAudioSpectrum = await listen<AudioSpectrumData>(
        'audio-spectrum',
        (event) => {
          if (event.payload) {
            this.audioSpectrum = event.payload;
          }
        }
      );
    } catch (err) {
      console.debug('Failed to register audio-spectrum listener:', err);
    }

    // 3c. Live Weather listener & initial load
    try {
      this.unlistenWeather = await listen<WeatherData>(
        'weather-update',
        (event) => {
          if (event.payload) {
            this.weather = event.payload;
          }
        }
      );
      this.refreshWeather();
    } catch (err) {
      console.debug('Failed to register weather listener:', err);
    }

    // 4. Listen for desktop notifications
    try {
      this.unlistenNotification = await listen<NotificationItem>(
        'island-notification',
        (event) => {
          if (event.payload) {
            this.showNotification(event.payload);
          }
        }
      );
    } catch (err) {
      console.debug('Failed to register notification listener:', err);
    }

    // 5. System Telemetry (initial sample + live event stream)
    try {
      const initialTelemetry = await invoke<SystemTelemetry>('get_system_telemetry');
      if (initialTelemetry) {
        this.telemetry = initialTelemetry;
      }
    } catch (err) {
      console.debug('Initial get_system_telemetry note:', err);
    }

    try {
      this.unlistenTelemetry = await listen<SystemTelemetry>(
        'system-telemetry',
        (event) => {
          if (event.payload) {
            this.telemetry = event.payload;
          }
        }
      );
    } catch (err) {
      console.debug('Failed to register system telemetry listener:', err);
    }

    // 6. Developer Integrations (Initial status + Agent & Build listeners)
    try {
      const dev = await invoke<DevStatusPayload>('get_dev_status');
      if (dev) {
        if (this.settings.show_agent_in_pill) {
          this.agent = dev.agent;
          this.recordAgentActivity(dev.agent);
        }
        this.build = dev.build;
        this.checkBuildWatchdog();
        if (dev.editor) {
          this.editor = dev.editor;
        }
      }
    } catch (err) {
      console.debug('Initial get_dev_status note:', err);
    }

    try {
      this.unlistenEditor = await listen<EditorPresence>('editor-presence-change', async (event) => {
        if (!this.settings.show_editor_in_pill) {
          this.editor = null;
          return;
        }
        const wasActive = this.hasActiveEditor;
        this.editor = event.payload;
        const nowActive = this.hasActiveEditor;

        if (this.mode === 'idle' && wasActive !== nowActive) {
          await this.syncNativeWindow();
        }
      });
    } catch (err) {
      console.debug('Failed to register editor listener:', err);
    }

    try {
      this.unlistenAgent = await listen<AgentStatus>('agent-status-change', async (event) => {
        if (!this.settings.show_agent_in_pill) {
          return;
        }
        const wasActive = this.hasActiveAgent;
        const prevWidth = this.targetWidth;
        this.agent = event.payload;
        this.recordAgentActivity(event.payload);
        if (event.payload.state === 'review') {
          this.pinnedPillModule = null;
          this.startReviewCountdown(event.payload.review_timeout_sec ?? 300);
        } else {
          this.stopReviewCountdown();
        }
        const nowActive = this.hasActiveAgent;

        if (this.mode === 'idle' && (wasActive !== nowActive || prevWidth !== this.targetWidth)) {
          await this.syncNativeWindow();
        }
      });
    } catch (err) {
      console.debug('Failed to register agent listener:', err);
    }

    try {
      this.unlistenBuild = await listen<BuildStatus>('build-status-change', async (event) => {
        const wasActive = this.hasActiveBuild;
        this.build = event.payload;
        this.checkBuildWatchdog();
        const nowActive = this.hasActiveBuild;

        if (this.mode === 'idle' && wasActive !== nowActive) {
          await this.syncNativeWindow();
        }
      });
    } catch (err) {
      console.debug('Failed to register build listener:', err);
    }

    // 7. Git Status (Initial sample + live event stream)
    try {
      const initialGit = await invoke<GitStatus>('get_git_status', {
        path: this.settings.watched_repo_path || null,
      });
      if (initialGit) {
        this.git = initialGit;
      }
    } catch (err) {
      console.debug('Initial get_git_status note:', err);
    }

    try {
      this.unlistenGit = await listen<GitStatus>('git-status-change', async (event) => {
        const wasActive = this.hasActiveGit;
        this.git = event.payload;
        const nowActive = this.hasActiveGit;

        if (this.mode === 'idle' && wasActive !== nowActive) {
          await this.syncNativeWindow();
        }
      });
    } catch (err) {
      console.debug('Failed to register git listener:', err);
    }

    // 8. System Tray & Global Shortcuts
    try {
      this.unlistenTrayToggle = await listen('tray-toggle-island', async () => {
        await this.toggle();
      });
    } catch (err) {
      console.debug('Failed to register tray-toggle listener:', err);
    }

    try {
      this.unlistenTrayCycle = await listen('tray-cycle-monitor', async () => {
        await this.cycleMonitor();
      });
    } catch (err) {
      console.debug('Failed to register tray-cycle listener:', err);
    }

    try {
      this.unlistenTraySettings = await listen('tray-open-settings', async () => {
        await this.openSettings();
      });
    } catch (err) {
      console.debug('Failed to register tray-settings listener:', err);
    }

    // Global keyboard shortcut handler
    try {
      this.unlistenShortcut = await listen<string>('shortcut-open-panel', async (event) => {
        const panel = event.payload;
        if (panel === 'toggle') {
          await this.toggle();
        } else if (panel === 'settings') {
          await this.openSettings();
        } else {
          await this.openPanel(panel as IslandMode);
        }
      });
    } catch (err) {
      console.debug('Failed to register shortcut listener:', err);
    }

    // 9. Hardware audio listener
    try {
      this.unlistenAudio = await listen<AudioStatus>('audio-status-change', async (event) => {
        const wasMuted = this.isMicMuted;
        this.audio = event.payload;
        const nowMuted = this.isMicMuted;

        if (this.mode === 'idle' && wasMuted !== nowMuted) {
          await this.syncNativeWindow();
        }
      });
    } catch (err) {
      console.debug('Failed to register audio listener:', err);
    }

    // 10. Live Clipboard listener
    try {
      this.unlistenClipboard = await listen<ClipboardData>('clipboard-change', (event) => {
        this.clipboard = event.payload;
      });
    } catch (err) {
      console.debug('Failed to register clipboard listener:', err);
    }

    // Live To-Do listener
    try {
      this.unlistenTodos = await listen<TodoItem[]>('todos-updated', (event) => {
        this.todos = event.payload;
      });
    } catch (err) {
      console.debug('Failed to register todos listener:', err);
    }

    // Live Focus Command listener & load daily stats
    this.loadFocusStatsFromStorage();
    try {
      this.unlistenFocus = await listen<{ action: string; minutes?: number; label?: string }>(
        'focus-command',
        (event) => {
          if (event.payload) {
            const { action, minutes, label } = event.payload;
            if (action === 'start') {
              this.startFocus(minutes || 25, label);
            } else if (action === 'stop') {
              this.stopFocus(true);
            } else if (action === 'pause') {
              this.pauseFocus();
            } else if (action === 'resume') {
              this.resumeFocus();
            } else if (action === 'open') {
              this.openFocus();
            }
          }
        }
      );
    } catch (err) {
      console.debug('Failed to register focus listener:', err);
    }

    // 11. Initial samples
    this.refreshPorts();
    this.refreshDocker();
    this.refreshAudio();
    this.refreshClipboard();
    this.refreshShelf();
    this.refreshTodos();
    this.refreshVaultStatus();

    // 11b. Prayer schedule listener & ticker
    try {
      this.unlistenPrayer = await listen<PrayerSchedule>('prayer-update', (event) => {
        if (event.payload) {
          this.prayerSchedule = event.payload;
        }
      });
      this.unlistenPrayerAlert = await listen<string>('prayer-alert', (event) => {
        this.playPrayerSound();
      });
      this.refreshPrayerSchedule();
      this.prayerTickerTimer = setInterval(() => {
        this.tickPrayerCountdown();
      }, 1000);
    } catch (err) {
      console.debug('Failed to register prayer listener:', err);
    }

    // 11c. Meeting & Call Detection Listener
    try {
      this.unlistenMeeting = await listen<MeetingInfo>('meeting-status-change', async (event) => {
        const prevActive = this.meeting?.is_active ?? false;
        this.meeting = event.payload;
        if (event.payload.is_active && !prevActive) {
          await this.syncNativeWindow();
        } else if (!event.payload.is_active && prevActive) {
          await this.syncNativeWindow();
        }
      });

      // Fetch initial meeting status
      try {
        const initMeeting = await invoke<MeetingInfo | null>('get_meeting_status');
        if (initMeeting) {
          this.meeting = initMeeting;
        }
      } catch {}

      // 1-second ticker for meeting duration
      this.meetingTickerTimer = setInterval(() => {
        if (this.meeting?.is_active) {
          this.meeting.elapsed_seconds += 1;
        }
      }, 1000);
    } catch (err) {
      console.debug('Failed to register meeting listener:', err);
    }

    // 12. Settings updated / Reposition events from IPC or Tray
    try {
      this.unlistenSettings = await listen<IslandSettings>('settings-updated', (event) => {
        this.settings = event.payload;
      });
    } catch (err) {
      console.debug('Failed to register settings-updated listener:', err);
    }

    try {
      this.unlistenTrayReposition = await listen('tray-reposition-island', async () => {
        await this.syncNativeWindow();
      });
    } catch (err) {
      console.debug('Failed to register tray-reposition listener:', err);
    }
  }

  destroyServices() {
    this.clearHoverTimers();
    this.clearInactivityTimer();
    if (this.unlistenSettings) {
      this.unlistenSettings();
      this.unlistenSettings = null;
    }
    if (this.unlistenPrayer) {
      this.unlistenPrayer();
      this.unlistenPrayer = null;
    }
    if (this.unlistenPrayerAlert) {
      this.unlistenPrayerAlert();
      this.unlistenPrayerAlert = null;
    }
    if (this.unlistenMeeting) {
      this.unlistenMeeting();
      this.unlistenMeeting = null;
    }
    if (this.meetingTickerTimer) {
      clearInterval(this.meetingTickerTimer);
      this.meetingTickerTimer = null;
    }
    if (this.prayerTickerTimer) {
      clearInterval(this.prayerTickerTimer);
      this.prayerTickerTimer = null;
    }
    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
    }
    if (this.unlistenTrayReposition) {
      this.unlistenTrayReposition();
      this.unlistenTrayReposition = null;
    }
    if (this.unlistenClipboard) {
      this.unlistenClipboard();
      this.unlistenClipboard = null;
    }
    if (this.unlistenTodos) {
      this.unlistenTodos();
      this.unlistenTodos = null;
    }
    if (this.unlistenAudio) {
      this.unlistenAudio();
      this.unlistenAudio = null;
    }
    if (this.unlistenMedia) {
      this.unlistenMedia();
      this.unlistenMedia = null;
    }
    if (this.unlistenAudioSpectrum) {
      this.unlistenAudioSpectrum();
      this.unlistenAudioSpectrum = null;
    }
    if (this.unlistenWeather) {
      this.unlistenWeather();
      this.unlistenWeather = null;
    }
    if (this.unlistenNotification) {
      this.unlistenNotification();
      this.unlistenNotification = null;
    }
    if (this.unlistenTelemetry) {
      this.unlistenTelemetry();
      this.unlistenTelemetry = null;
    }
    if (this.unlistenAgent) {
      this.unlistenAgent();
      this.unlistenAgent = null;
    }
    if (this.unlistenBuild) {
      this.unlistenBuild();
      this.unlistenBuild = null;
    }
    if (this.unlistenGit) {
      this.unlistenGit();
      this.unlistenGit = null;
    }
    if (this.unlistenEditor) {
      this.unlistenEditor();
      this.unlistenEditor = null;
    }
    if (this.unlistenTrayToggle) {
      this.unlistenTrayToggle();
      this.unlistenTrayToggle = null;
    }
    if (this.unlistenTrayCycle) {
      this.unlistenTrayCycle();
      this.unlistenTrayCycle = null;
    }
    if (this.unlistenTraySettings) {
      this.unlistenTraySettings();
      this.unlistenTraySettings = null;
    }
    if (this.unlistenShortcut) {
      this.unlistenShortcut();
      this.unlistenShortcut = null;
    }
    if (this.unlistenFocus) {
      this.unlistenFocus();
      this.unlistenFocus = null;
    }
    this.stopFocusInterval();
    this.stopLyricsPosTimer();
    this.stopAgentElapsedTimer();
    this.stopReviewCountdown();
    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
      this.notificationTimeout = null;
    }
  }

  private stopLyricsPosTimer() {
    if (this.lyricsPosTimer) {
      clearInterval(this.lyricsPosTimer);
      this.lyricsPosTimer = null;
    }
  }

  reviewRemainingSec = $state<number | null>(null);
  private reviewCountdownTimer: ReturnType<typeof setInterval> | null = null;

  get reviewCountdownFormatted(): string | null {
    if (this.reviewRemainingSec === null) return null;
    const secs = Math.max(0, this.reviewRemainingSec);
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private startReviewCountdown(seconds: number) {
    this.stopReviewCountdown();
    this.reviewRemainingSec = Math.max(0, Math.round(seconds));
    this.reviewCountdownTimer = setInterval(() => {
      if (this.reviewRemainingSec === null) {
        this.stopReviewCountdown();
        return;
      }
      if (this.reviewRemainingSec > 0) {
        this.reviewRemainingSec -= 1;
      } else {
        this.stopReviewCountdown();
      }
    }, 1000);
  }

  private stopReviewCountdown() {
    if (this.reviewCountdownTimer) {
      clearInterval(this.reviewCountdownTimer);
      this.reviewCountdownTimer = null;
    }
    this.reviewRemainingSec = null;
  }

  private stopAgentElapsedTimer() {
    if (this.agentElapsedTimer) {
      clearInterval(this.agentElapsedTimer);
      this.agentElapsedTimer = null;
    }
  }

  private recordAgentActivity(status: AgentStatus) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const time = `${hh}:${mm}`;
    const last = this.agentTimeline[this.agentTimeline.length - 1];

    if (
      status.state !== 'idle' &&
      (!last || last.message !== status.message || last.state !== status.state)
    ) {
      this.agentActivityCounter += 1;
      const entry: AgentActivityEntry = {
        id: this.agentActivityCounter,
        time,
        state: status.state,
        message: status.message,
        task: status.task,
      };
      this.agentTimeline = [...this.agentTimeline.slice(-19), entry];
    }

    if (status.state === 'working' || status.state === 'thinking') {
      if (this.agentStartedAt === null) {
        this.agentStartedAt = Date.now();
        this.agentElapsedSeconds = 0;
      }
      if (!this.agentElapsedTimer) {
        this.agentElapsedTimer = setInterval(() => {
          if (this.agentStartedAt !== null) {
            this.agentElapsedSeconds = Math.floor((Date.now() - this.agentStartedAt) / 1000);
          }
        }, 1000);
      }
    } else if (status.state === 'idle') {
      this.stopAgentElapsedTimer();
      this.stopReviewCountdown();
      this.agentStartedAt = null;
      this.agentElapsedSeconds = 0;
    } else {
      this.stopAgentElapsedTimer();
    }
  }

  get agentElapsedFormatted(): string {
    const secs = this.agentElapsedSeconds;
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private handleMediaUpdate(meta: MediaMetadata | null) {
    if (!meta || meta.status === 'Stopped') {
      this.currentMedia = meta;
      this.stopLyricsPosTimer();
      this.currentLyrics = null;
      this.lastLyricsTrackKey = '';
      this.interpolatedMediaMs = 0;
      this.lyricsOffsetMs = 0;
      this.lastReportedMprisPosMs = -1;
      return;
    }

    const key = `${meta.artist}::${meta.title}`.toLowerCase();
    const isNewTrack = key !== this.lastLyricsTrackKey;
    const prev = this.currentMedia;

    // Preserve length_ms and art_url if the player temporarily omits them on a metadata/position update for the same track
    const mergedMeta: MediaMetadata = !isNewTrack && prev
      ? {
          ...meta,
          length_ms:
            meta.length_ms && meta.length_ms > 0
              ? meta.length_ms
              : prev.length_ms,
          art_url: meta.art_url ?? prev.art_url,
        }
      : {
          ...meta,
          length_ms:
            meta.length_ms && meta.length_ms > 0
              ? meta.length_ms
              : null,
        };

    this.currentMedia = mergedMeta;
    const posMs = mergedMeta.position_ms ?? 0;

    if (isNewTrack) {
      this.lastLyricsTrackKey = key;
      this.lyricsOffsetMs = 0;
      this.lastReportedMprisPosMs = posMs;
      this.lastMediaAnchorPosMs = posMs;
      this.lastMediaAnchorTime = Date.now();
      this.interpolatedMediaMs = posMs;
      if (this.settings.show_lyrics_in_media || this.settings.show_lyrics_in_pill) {
        this.fetchLyricsForTrack(mergedMeta);
      }
    } else {
      const currentInterp =
        meta.status === 'Playing'
          ? this.lastMediaAnchorPosMs + (Date.now() - this.lastMediaAnchorTime)
          : this.interpolatedMediaMs;
      const posChanged = posMs !== this.lastReportedMprisPosMs;
      const largeDrift = Math.abs(currentInterp - posMs) >= 2200;

      // Avoid snapping backward on stale/unchanged D-Bus position reports during playback
      if (meta.status !== 'Playing' || posChanged || largeDrift) {
        this.lastReportedMprisPosMs = posMs;
        this.lastMediaAnchorPosMs = posMs;
        this.lastMediaAnchorTime = Date.now();
        this.interpolatedMediaMs = posMs;
      }
    }

    if (meta.status === 'Playing') {
      if (!this.lyricsPosTimer) {
        this.lyricsPosTimer = setInterval(() => {
          if (this.currentMedia?.status === 'Playing') {
            this.interpolatedMediaMs = this.lastMediaAnchorPosMs + (Date.now() - this.lastMediaAnchorTime);
          }
        }, 200);
      }
    } else {
      this.stopLyricsPosTimer();
    }
  }

  adjustLyricsOffset(deltaMs: number) {
    this.lyricsOffsetMs += deltaMs;
  }

  resetLyricsOffset() {
    this.lyricsOffsetMs = 0;
  }

  async fetchLyricsForTrack(meta: MediaMetadata) {
    if (!meta.title || meta.title === 'Unknown Track') {
      this.currentLyrics = null;
      return;
    }
    const reqKey = `${meta.artist}::${meta.title}`.toLowerCase();
    this.isLyricsLoading = true;
    try {
      const res = await invoke<TrackLyrics | null>('get_track_lyrics', {
        title: meta.title,
        artist: meta.artist,
        album: meta.album || null,
        durationMs: meta.length_ms ?? null,
      });
      if (this.lastLyricsTrackKey === reqKey) {
        this.currentLyrics = res;
        if (this.mode === 'idle') {
          await this.syncNativeWindow();
        }
      }
    } catch (err) {
      console.debug('Lyrics fetch note:', err);
      if (this.lastLyricsTrackKey === reqKey) {
        this.currentLyrics = null;
      }
    } finally {
      if (this.lastLyricsTrackKey === reqKey) {
        this.isLyricsLoading = false;
      }
    }
  }

  async searchLyrics(query: string): Promise<LyricsSearchCandidate[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    return await invoke<LyricsSearchCandidate[]>('search_track_lyrics', { query: trimmed });
  }

  async selectManualLyrics(candidate: LyricsSearchCandidate) {
    this.currentLyrics = candidate.lyrics;
    if (this.currentMedia) {
      try {
        await invoke('set_manual_track_lyrics', {
          title: this.currentMedia.title,
          artist: this.currentMedia.artist,
          lyrics: candidate.lyrics,
        });
      } catch (err) {
        console.debug('set_manual_track_lyrics note:', err);
      }
    }
    if (this.mode === 'idle') {
      await this.syncNativeWindow();
    }
  }

  async syncNativeWindow(overrideWidth?: number, overrideHeight?: number) {
    const dim = this.dimensions;
    const w = overrideWidth ?? dim.width;
    const h = overrideHeight ?? (dim.height + (this.mode === 'idle' ? 0 : 14));
    this.isSyncing = true;
    try {
      await invoke('resize_and_center_island', {
        width: w,
        height: h,
        topMargin: this.settings.top_margin,
      });
    } catch (err) {
      console.debug('Native resize_and_center_island note:', err);
    } finally {
      this.isSyncing = false;
    }
  }
}

export const islandState = new IslandStore();
