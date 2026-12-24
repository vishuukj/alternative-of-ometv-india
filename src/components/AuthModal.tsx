import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { Mail, Lock, UserRound, X, Loader2, ExternalLink, Copy, Check } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, googleProvider } from '../lib/firebase';

const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
const FIREBASE_AUTH_DOMAINS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGuestFallback: () => void;
  onAuthenticated: (providerLabel: string) => void;
}

function getFriendlyAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups and try again.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in the Firebase Console yet. Enable it under Authentication → Sign-in method, or use Google / Guest.';
    case 'auth/unauthorized-domain':
      return 'This app domain is not authorized for Google Sign-In in Firebase yet. Add the domain below under Authentication → Settings → Authorized domains.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onGuestFallback,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingAction, setLoadingAction] = useState<'google' | 'email' | 'guest' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorHelp, setErrorHelp] = useState<'provider' | 'domain' | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  if (!open) return null;

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const copyHostname = async () => {
    if (!currentHostname || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(currentHostname);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const applyAuthError = (err: unknown) => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/operation-not-allowed') {
      setErrorHelp('provider');
    } else if (code === 'auth/unauthorized-domain') {
      setErrorHelp('domain');
    } else {
      setErrorHelp(null);
    }
    setError(getFriendlyAuthError(err));
  };

  const handleGoogle = async () => {
    setError(null);
    setErrorHelp(null);
    setLoadingAction('google');
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthenticated('Signed in with Google');
      onClose();
    } catch (err) {
      applyAuthError(err);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorHelp(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setLoadingAction('email');
    try {
      if (mode === 'signup') {
        await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        onAuthenticated('Account created');
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        onAuthenticated('Signed in');
      }
      setPassword('');
      onClose();
    } catch (err) {
      applyAuthError(err);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setLoadingAction('guest');
    try {
      await signInAnonymously(auth);
      onAuthenticated('Continuing as Guest');
      onClose();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        // Keep the user friction-free: continue into chat as a local guest
        onGuestFallback();
        onClose();
      } else {
        setError(getFriendlyAuthError(err));
      }
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-semibold text-white">
              {mode === 'signin' ? 'Sign in to VibeGlobe' : 'Create your account'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Sync your display name, region, interests, and blocked list across devices
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close sign in dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          disabled={loadingAction !== null}
          onClick={() => void handleGoogle()}
          className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#1F2937] bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-60"
        >
          {loadingAction === 'google' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          Continue with Google
        </button>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
          <span className="h-px flex-1 bg-[#1F2937]" />
          <span>or use email</span>
          <span className="h-px flex-1 bg-[#1F2937]" />
        </div>

        {/* Email / Password Form */}
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-300">Email</span>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F19] py-2.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-300">Password</span>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F19] py-2.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs leading-relaxed text-rose-300">
              <p>{error}</p>
              {errorHelp === 'provider' && (
                <a
                  href={FIREBASE_AUTH_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 font-semibold text-indigo-300 underline decoration-indigo-400/60 underline-offset-2 hover:text-indigo-200"
                >
                  Open Firebase Sign-in Method Settings
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {errorHelp === 'domain' && (
                <div className="mt-2.5 space-y-2">
                  {currentHostname && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-400/25 bg-[#0B0F19]/80 px-2.5 py-1.5">
                      <code className="truncate font-mono text-[11px] text-slate-200">
                        {currentHostname}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyHostname()}
                        className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-300 transition-colors hover:bg-indigo-500/20 hover:text-indigo-200"
                      >
                        {copiedDomain ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  <a
                    href={FIREBASE_AUTH_DOMAINS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-indigo-300 underline decoration-indigo-400/60 underline-offset-2 hover:text-indigo-200"
                  >
                    Open Firebase Authorized Domains Settings
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loadingAction !== null}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-60"
          >
            {loadingAction === 'email' && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-3 text-center text-xs text-slate-400">
          {mode === 'signin' ? (
            <>
              New to VibeGlobe?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setErrorHelp(null);
                }}
                className="font-medium text-indigo-400 hover:text-indigo-300"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setErrorHelp(null);
                }}
                className="font-medium text-indigo-400 hover:text-indigo-300"
              >
                Sign in
              </button>
            </>
          )}
        </div>

        {/* Continue as Guest */}
        <div className="mt-5 border-t border-[#1F2937] pt-4">
          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={() => void handleGuest()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#1F2937] bg-[#0B0F19] px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-60"
          >
            {loadingAction === 'guest' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserRound className="h-4 w-4" />
            )}
            Continue as Guest
          </button>
        </div>
      </div>
    </div>
  );
};
