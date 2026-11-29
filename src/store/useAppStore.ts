import { create } from 'zustand';
import { AppSettings, MediaAsset, Project } from '../types/editor';
import { DEFAULT_REMOTE_FLAGS, RemoteBannerFlags } from '../services/firebase';
import { isRtlLanguage } from '../i18n/translations';

const SETTINGS_KEY = 'silenceflow_settings_v1';
const FAV_PRESETS_KEY = 'silenceflow_fav_presets_v1';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'en',
  defaultWidth: 1080,
  defaultHeight: 1920,
  defaultFps: 30,
  previewQuality: 'full',
  autosaveSeconds: 4,
  haptics: true,
  showGrid: false,
  showSafeZones: false,
  autoCloudSync: false,
};

function loadInitialSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadFavPresets(): string[] {
  try {
    const raw = localStorage.getItem(FAV_PRESETS_KEY);
    return raw ? JSON.parse(raw) : ['preset_sig_0', 'preset_sig_1', 'preset_sig_2'];
  } catch {
    return ['preset_sig_0', 'preset_sig_1'];
  }
}

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

interface AppState {
  screen: 'splash' | 'auth' | 'home' | 'editor';
  authReady: boolean;
  user: AuthUserSummary | null;
  isGuest: boolean;
  projects: Project[];
  mediaLibrary: MediaAsset[];
  settings: AppSettings;
  remoteFlags: RemoteBannerFlags;
  favoritePresetIds: string[];
  customFonts: string[];
  toast: { id: number; message: string; tone: 'info' | 'error' | 'success' } | null;
  droppedFrames: number;
  settingsOpen: boolean;
  permissionPrompt: {
    kind: 'media' | 'microphone';
    onContinue: () => void;
  } | null;

  setScreen: (screen: AppState['screen']) => void;
  setAuthReady: (ready: boolean) => void;
  setUser: (user: AuthUserSummary | null) => void;
  setGuest: (guest: boolean) => void;
  setProjects: (projects: Project[]) => void;
  setMediaLibrary: (media: MediaAsset[]) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setRemoteFlags: (flags: RemoteBannerFlags) => void;
  toggleFavoritePreset: (id: string) => void;
  setCustomFonts: (fonts: string[]) => void;
  showToast: (message: string, tone?: 'info' | 'error' | 'success') => void;
  clearToast: () => void;
  incrementDroppedFrames: () => void;
  setSettingsOpen: (open: boolean) => void;
  setPermissionPrompt: (prompt: AppState['permissionPrompt']) => void;
}

export function applyThemeAndDir(settings: AppSettings) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  if (settings.theme === 'dark') {
    html.classList.add('dark');
  } else {
    html.classList.remove('dark');
  }
  html.dir = isRtlLanguage(settings.language) ? 'rtl' : 'ltr';
  html.lang = settings.language;
}

const initialSettings = loadInitialSettings();
applyThemeAndDir(initialSettings);

export const useAppStore = create<AppState>((set, get) => ({
  screen: 'splash',
  authReady: false,
  user: null,
  isGuest: false,
  projects: [],
  mediaLibrary: [],
  settings: initialSettings,
  remoteFlags: DEFAULT_REMOTE_FLAGS,
  favoritePresetIds: loadFavPresets(),
  customFonts: [],
  toast: null,
  droppedFrames: 0,
  settingsOpen: false,
  permissionPrompt: null,

  setScreen: (screen) => set({ screen }),
  setAuthReady: (authReady) => set({ authReady }),
  setUser: (user) => set({ user }),
  setGuest: (isGuest) => set({ isGuest }),
  setProjects: (projects) => set({ projects }),
  setMediaLibrary: (mediaLibrary) => set({ mediaLibrary }),
  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    applyThemeAndDir(next);
    set({ settings: next });
  },
  setRemoteFlags: (remoteFlags) => set({ remoteFlags }),
  toggleFavoritePreset: (id) => {
    const cur = get().favoritePresetIds;
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    try {
      localStorage.setItem(FAV_PRESETS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    set({ favoritePresetIds: next });
  },
  setCustomFonts: (customFonts) => set({ customFonts }),
  showToast: (message, tone = 'info') => {
    const id = Date.now();
    set({ toast: { id, message, tone } });
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 2800);
  },
  clearToast: () => set({ toast: null }),
  incrementDroppedFrames: () => set((s) => ({ droppedFrames: s.droppedFrames + 1 })),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setPermissionPrompt: (permissionPrompt) => set({ permissionPrompt }),
}));
