import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen, SplashScreen } from './components/SplashAuthScreen';
import { HomeScreen } from './components/HomeScreen';
import { EditorScreen } from './components/editor/EditorScreen';
import { SettingsModal } from './components/SettingsModal';
import { PermissionCardModal } from './components/PermissionCardModal';
import { OfflineBanner } from './components/PWAInstallButton';
import { applyThemeAndDir, useAppStore } from './store/useAppStore';
import {
  fetchRemoteBannerConfig,
  subscribeAuthState,
  testFirestoreConnection,
} from './services/firebase';
import { restoreSavedCustomFonts } from './utils/fonts';

export default function App() {
  const {
    screen,
    settings,
    toast,
    setAuthReady,
    setUser,
    setRemoteFlags,
    setCustomFonts,
  } = useAppStore();

  useEffect(() => {
    applyThemeAndDir(settings);
  }, [settings]);

  useEffect(() => {
    testFirestoreConnection();
    fetchRemoteBannerConfig().then(setRemoteFlags).catch(() => {});
    restoreSavedCustomFonts().then(setCustomFonts).catch(() => {});

    const unsub = subscribeAuthState((fbUser) => {
      if (fbUser) {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
        });
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [setAuthReady, setCustomFonts, setRemoteFlags, setUser]);

  return (
    <ErrorBoundary>
      <div className="min-h-screen w-full bg-[var(--sf-bg)] text-[var(--sf-text)]">
        <OfflineBanner />

        {screen === 'splash' && <SplashScreen />}
        {screen === 'auth' && <AuthScreen />}
        {screen === 'home' && <HomeScreen />}
        {screen === 'editor' && <EditorScreen />}

        <SettingsModal />
        <PermissionCardModal />

        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl liquid-glass-strong text-xs font-medium shadow-lg pointer-events-none ${
                toast.tone === 'error'
                  ? 'border-rose-500/50 text-rose-200'
                  : toast.tone === 'success'
                    ? 'border-emerald-500/50 text-emerald-200'
                    : ''
              }`}
            >
              {toast.message}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ErrorBoundary>
  );
}
