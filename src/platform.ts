const memStore = new Map<string, string>();
const PROGRESS_KEY = 'power_friends_progress';
const LEGACY_PROGRESS_KEY = 'feline_force_progress';

export interface SavedProgress {
  bestScore: number;
  totalRescued: number;
  totalBossesDefeated: number;
}

const DEFAULT_PROGRESS: SavedProgress = {
  bestScore: 0,
  totalRescued: 0,
  totalBossesDefeated: 0,
};

declare global {
  interface Window {
    powerFriendsDesktop?: {
      isDesktop?: boolean;
      quit?: () => void;
      toggleFullscreen?: () => void;
    };
  }
}

export function isDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.powerFriendsDesktop?.isDesktop || navigator.userAgent.includes('Electron'));
}

export function isTouchCapable(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

export function quitDesktopApp(): void {
  try {
    window.powerFriendsDesktop?.quit?.();
  } catch {
    // Ignore outside desktop shell
  }
}

export function toggleAppFullscreen(): void {
  try {
    if (window.powerFriendsDesktop?.toggleFullscreen) {
      window.powerFriendsDesktop.toggleFullscreen();
      return;
    }
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  } catch {
    // Ignore if browser/webview blocks fullscreen
  }
}

export async function loadProgress(): Promise<SavedProgress> {
  try {
    const raw =
      window.localStorage.getItem(PROGRESS_KEY) ??
      window.localStorage.getItem(LEGACY_PROGRESS_KEY);
    if (raw) {
      return { ...DEFAULT_PROGRESS, ...JSON.parse(raw) };
    }
  } catch {
    const raw = memStore.get(PROGRESS_KEY);
    if (raw) return { ...DEFAULT_PROGRESS, ...JSON.parse(raw) };
  }
  return { ...DEFAULT_PROGRESS };
}

export async function saveProgress(data: SavedProgress): Promise<void> {
  const serialized = JSON.stringify(data);
  try {
    window.localStorage.setItem(PROGRESS_KEY, serialized);
  } catch {
    memStore.set(PROGRESS_KEY, serialized);
  }
}

const BODY_CONTROL_KEY = 'power_friends_body_control';

export function loadBodyControlSetting(): boolean {
  try {
    const raw = window.localStorage.getItem(BODY_CONTROL_KEY);
    if (raw !== null) return raw === '1' || raw === 'true';
  } catch {
    const raw = memStore.get(BODY_CONTROL_KEY);
    if (raw !== null && raw !== undefined) return raw === '1' || raw === 'true';
  }
  return false;
}

export function saveBodyControlSetting(enabled: boolean): void {
  const val = enabled ? '1' : '0';
  try {
    window.localStorage.setItem(BODY_CONTROL_KEY, val);
  } catch {
    memStore.set(BODY_CONTROL_KEY, val);
  }
}

