import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, KeyRound, Mail, User as UserIcon } from 'lucide-react';
import { SILENCE_ICON_IMAGE } from '../utils/sampleMedia';
import { useAppStore } from '../store/useAppStore';
import { t } from '../i18n/translations';
import {
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../services/firebase';

export const SplashScreen: React.FC = () => {
  const { setScreen, user, isGuest } = useAppStore();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const delay = params.get('autostart') === '1' ? 80 : 1150;
    const timer = setTimeout(() => {
      if (user || isGuest || params.get('autostart') === '1') {
        if (!user && !isGuest) useAppStore.getState().setGuest(true);
        setScreen('home');
      } else {
        setScreen('auth');
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [user, isGuest, setScreen]);

  return (
    <div className="fixed inset-0 bg-[#000000] flex flex-col items-center justify-center select-none z-50">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        className="relative flex flex-col items-center gap-6"
      >
        <div
          className="w-36 h-36 rounded-full overflow-hidden shadow-[0_0_64px_rgba(124,92,255,0.35)]"
          style={{ border: '1px solid rgba(255,255,255,0.14)' }}
        >
          <img
            src={SILENCE_ICON_IMAGE}
            alt="SilenceFlow"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-white">SilenceFlow</h1>
          <p className="text-xs text-[#9498AD]">Keyframe Motion & Video Studio</p>
        </div>
      </motion.div>
    </div>
  );
};

export const AuthScreen: React.FC = () => {
  const { settings, setScreen, setGuest, setUser, showToast } = useAppStore();
  const lang = settings.language;

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim()) {
      setErrorMsg('Please enter your email address.');
      return;
    }
    if (mode !== 'forgot' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await resetPassword(email);
        showToast(t(lang, 'resetPasswordSent'), 'success');
        setMode('login');
      } else if (mode === 'signup') {
        const u = await signUpWithEmail(email, password, displayName || 'Creator');
        setUser({
          uid: u.uid,
          email: u.email,
          displayName: u.displayName,
          photoURL: u.photoURL,
        });
        setGuest(false);
        setScreen('home');
      } else {
        const u = await signInWithEmail(email, password);
        setUser({
          uid: u.uid,
          email: u.email,
          displayName: u.displayName,
          photoURL: u.photoURL,
        });
        setGuest(false);
        setScreen('home');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (msg.includes('operation-not-allowed')) {
        setErrorMsg(
          'Email/Password provider is not enabled yet in Firebase Console. Use Google Sign-In or Continue as Guest, or enable Email/Password in Firebase Console -> Authentication.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const u = await signInWithGoogle();
      setUser({
        uid: u.uid,
        email: u.email,
        displayName: u.displayName,
        photoURL: u.photoURL,
      });
      setGuest(false);
      setScreen('home');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGuest = () => {
    setGuest(true);
    setScreen('home');
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 bg-[var(--sf-bg)]">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="w-full max-w-md rounded-3xl liquid-glass-strong p-6 sm:p-8 space-y-6"
      >
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-black shrink-0 border border-white/15">
            <img
              src={SILENCE_ICON_IMAGE}
              alt="SilenceFlow"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{t(lang, 'appName')}</h1>
            <p className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'tagline')}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-black/15 dark:bg-white/5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`min-h-[44px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-[#7C5CFF] text-white' : 'text-[var(--sf-text-muted)]'
            }`}
          >
            {t(lang, 'signIn')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
            }}
            className={`min-h-[44px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              mode === 'signup' ? 'bg-[#7C5CFF] text-white' : 'text-[var(--sf-text-muted)]'
            }`}
          >
            {t(lang, 'signUp')}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <label className="block space-y-1">
              <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'displayName')}</span>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-2xl bg-black/10 dark:bg-white/5 border border-[var(--sf-border)] text-sm focus:outline-none focus:border-[#7C5CFF]"
                />
              </div>
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'email')}</span>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com"
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-2xl bg-black/10 dark:bg-white/5 border border-[var(--sf-border)] text-sm focus:outline-none focus:border-[#7C5CFF]"
              />
            </div>
          </label>

          {mode !== 'forgot' && (
            <label className="block space-y-1">
              <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'password')}</span>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-2xl bg-black/10 dark:bg-white/5 border border-[var(--sf-border)] text-sm focus:outline-none focus:border-[#7C5CFF]"
                />
              </div>
            </label>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-2.5">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setMode(mode === 'forgot' ? 'login' : 'forgot')}
              className="text-xs text-[#3DE0FF] hover:underline min-h-[44px] cursor-pointer"
            >
              {mode === 'forgot' ? t(lang, 'signIn') : t(lang, 'forgotPassword')}
            </button>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[46px] rounded-2xl bg-[#7C5CFF] hover:bg-[#6D4AF5] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <span>
              {mode === 'forgot'
                ? 'Send reset email'
                : mode === 'signup'
                  ? t(lang, 'signUp')
                  : t(lang, 'signIn')}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="space-y-2.5 pt-2 border-t border-[var(--sf-border)]">
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full min-h-[46px] rounded-2xl liquid-glass text-sm font-medium flex items-center justify-center gap-2.5 hover:border-[#3DE0FF]/50 transition-colors cursor-pointer"
          >
            <span>{t(lang, 'continueWithGoogle')}</span>
          </button>

          <button
            type="button"
            onClick={handleGuest}
            className="w-full min-h-[46px] rounded-2xl bg-black/10 dark:bg-white/5 hover:bg-white/10 text-sm font-medium text-[var(--sf-text)] transition-colors cursor-pointer"
          >
            {t(lang, 'continueAsGuest')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
