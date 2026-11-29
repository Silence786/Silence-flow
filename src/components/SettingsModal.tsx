import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Cloud, Globe, Moon, Smartphone, Sun, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SUPPORTED_LANGUAGES, t } from '../i18n/translations';
import { clearMediaProxyCache } from '../services/indexedDb';
import { signOutUser } from '../services/firebase';
import { PreviewQuality } from '../types/editor';

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    settings,
    updateSettings,
    user,
    setUser,
    setGuest,
    setScreen,
    droppedFrames,
    showToast,
  } = useAppStore();
  const lang = settings.language;

  const handleClearCache = async () => {
    const count = await clearMediaProxyCache();
    showToast(`${t(lang, 'cacheCleared')} (${count})`, 'success');
  };

  const handleSignOut = async () => {
    await signOutUser();
    setUser(null);
    setGuest(false);
    setSettingsOpen(false);
    setScreen('auth');
  };

  return (
    <AnimatePresence>
      {settingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl liquid-glass-strong p-6 space-y-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t(lang, 'settings')}</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Theme */}
            <div className="space-y-2">
              <span className="text-xs text-[var(--sf-text-muted)]">Appearance</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateSettings({ theme: 'dark' })}
                  className={`min-h-[44px] px-3 rounded-2xl flex items-center justify-center gap-2 text-xs font-medium border cursor-pointer ${
                    settings.theme === 'dark'
                      ? 'bg-[#7C5CFF]/25 border-[#7C5CFF] text-white'
                      : 'bg-black/10 dark:bg-white/5 border-[var(--sf-border)]'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  <span>{t(lang, 'themeDark')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ theme: 'light' })}
                  className={`min-h-[44px] px-3 rounded-2xl flex items-center justify-center gap-2 text-xs font-medium border cursor-pointer ${
                    settings.theme === 'light'
                      ? 'bg-[#7C5CFF]/20 border-[#7C5CFF]'
                      : 'bg-black/10 dark:bg-white/5 border-[var(--sf-border)]'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span>{t(lang, 'themeLight')}</span>
                </button>
              </div>
            </div>

            {/* Language */}
            <label className="block space-y-2">
              <span className="text-xs text-[var(--sf-text-muted)] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                {t(lang, 'language')}
              </span>
              <select
                value={settings.language}
                onChange={(e) =>
                  updateSettings({ language: e.target.value as typeof settings.language })
                }
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-black/15 dark:bg-white/10 border border-[var(--sf-border)] text-sm"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#14141C] text-white">
                    {l.nativeLabel} ({l.label}){l.rtl ? ' — RTL' : ''}
                  </option>
                ))}
              </select>
            </label>

            {/* Preview Quality & Default FPS */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <span className="text-xs text-[var(--sf-text-muted)]">Preview quality</span>
                <div className="grid grid-cols-3 gap-1">
                  {(['full', 'half', 'quarter'] as PreviewQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updateSettings({ previewQuality: q })}
                      className={`min-h-[44px] rounded-xl text-xs capitalize cursor-pointer ${
                        settings.previewQuality === q
                          ? 'bg-[#7C5CFF] text-white'
                          : 'bg-black/10 dark:bg-white/5 text-[var(--sf-text-muted)]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs text-[var(--sf-text-muted)]">Default FPS</span>
                <div className="grid grid-cols-3 gap-1">
                  {([24, 30, 60] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => updateSettings({ defaultFps: f })}
                      className={`min-h-[44px] rounded-xl text-xs font-mono-num cursor-pointer ${
                        settings.defaultFps === f
                          ? 'bg-[#7C5CFF] text-white'
                          : 'bg-black/10 dark:bg-white/5 text-[var(--sf-text-muted)]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Autosave & Haptics */}
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs text-[var(--sf-text-muted)]">
                  {t(lang, 'autosaveInterval')} ({settings.autosaveSeconds}s)
                </span>
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={settings.autosaveSeconds}
                  onChange={(e) => updateSettings({ autosaveSeconds: Number(e.target.value) })}
                  className="w-full accent-[#7C5CFF]"
                />
              </label>

              <div className="flex items-center justify-between px-3 rounded-2xl bg-black/10 dark:bg-white/5 min-h-[44px]">
                <span className="text-xs font-medium">{t(lang, 'haptics')}</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ haptics: !settings.haptics })}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                    settings.haptics ? 'bg-[#7C5CFF]' : 'bg-white/20'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      settings.haptics ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Cloud & Account */}
            <div className="rounded-2xl bg-black/10 dark:bg-white/5 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Cloud className="w-4 h-4 text-[#3DE0FF] shrink-0" />
                  <span className="text-sm font-medium truncate">
                    {user ? user.displayName || user.email : 'Guest Mode (Offline)'}
                  </span>
                </div>
                {user ? (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="min-h-[40px] px-3 rounded-xl text-xs text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    {t(lang, 'signOut')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      setScreen('auth');
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-[#7C5CFF] text-white text-xs cursor-pointer"
                  >
                    {t(lang, 'signIn')}
                  </button>
                )}
              </div>

              {user && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--sf-text-muted)]">
                    {t(lang, 'autoCloudSync')}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateSettings({ autoCloudSync: !settings.autoCloudSync })}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                      settings.autoCloudSync ? 'bg-[#3DE0FF]' : 'bg-white/20'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        settings.autoCloudSync ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>

            {/* Cache & Telemetry */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleClearCache}
                className="min-h-[44px] px-4 rounded-2xl liquid-glass text-xs font-medium flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span>{t(lang, 'clearCache')}</span>
              </button>
              <span className="text-xs text-[var(--sf-text-muted)] font-mono-num">
                Dropped frames: {droppedFrames}
              </span>
            </div>

            {/* Capacitor Android APK Note */}
            <div className="rounded-2xl bg-black/10 dark:bg-white/5 p-3.5 space-y-1.5 text-xs text-[var(--sf-text-muted)]">
              <div className="flex items-center gap-1.5 font-medium text-[var(--sf-text)]">
                <Smartphone className="w-3.5 h-3.5 text-[#7C5CFF]" />
                <span>{t(lang, 'capacitorGuide')}</span>
              </div>
              <p className="font-mono-num text-[11px] leading-relaxed">
                npm run build → npx cap add android → npx cap sync android → ./gradlew assembleRelease
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
