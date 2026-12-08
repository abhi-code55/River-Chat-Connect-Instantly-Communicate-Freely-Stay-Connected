import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Moon, Sun } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

interface AuthPageProps {
  initialOobCode?: string | null;
}

export function AuthPage({ initialOobCode = null }: AuthPageProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendResetEmail,
    completePasswordReset,
    resolvedTheme,
    setThemePreference,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialOobCode ? 'reset' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (initialOobCode) {
      setMode('reset');
    }
  }, [initialOobCode]);

  const clearFeedback = () => {
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleGoogleSignIn = async () => {
    clearFeedback();
    setGoogleSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'signup') {
        if (!name.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await signUpWithEmail(name, email, password);
      } else if (mode === 'forgot') {
        if (!email.trim()) {
          throw new Error('Please enter your account email address.');
        }
        await sendResetEmail(email);
        setSuccessMessage(
          'Password reset instructions have been sent to your email. Check your inbox and spam folder.'
        );
      } else if (mode === 'reset') {
        if (!initialOobCode) {
          throw new Error('Reset link is missing or expired.');
        }
        if (password.length < 6) {
          throw new Error('New password must be at least 6 characters long.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await completePasswordReset(initialOobCode, password);
        setSuccessMessage('Your password has been updated. You can now sign in.');
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        window.history.replaceState({}, '', import.meta.env.BASE_URL || '/');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12 dark:bg-[#0E1116]">
      {/* Left architectural showcase panel (desktop) */}
      <div className="relative hidden overflow-hidden bg-slate-900 lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <img
          src={`${import.meta.env.BASE_URL}src/assets/images/nexa_auth_architecture_1795496134666.jpg`}
          alt="Frosted architectural glass and brushed dark slate interior"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/30" />

        <div className="relative z-10 flex items-center gap-2.5 p-8">
          <BrandMark size="md" className="!bg-white/15 backdrop-blur-sm" />
          <span className="font-display text-lg font-bold tracking-tight text-white">River Chat</span>
        </div>

        <div className="relative z-10 p-8 pb-10">
          <h2 className="font-display text-3xl leading-tight font-semibold text-balance text-white">
            Focused intelligence for research, engineering, and clear thinking.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200">
            Real-time streaming responses, multimodal image and document analysis, persistent searchable history, and private per-user storage.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
            <span>Gemini Streaming</span>
            <span aria-hidden="true">&middot;</span>
            <span>Vision &amp; Files</span>
            <span aria-hidden="true">&middot;</span>
            <span>Private Cloud Sync</span>
          </div>
        </div>
      </div>

      {/* Right auth workspace */}
      <div className="relative flex flex-col justify-between px-6 py-8 sm:px-12 lg:col-span-7">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:invisible">
            <BrandMark size="sm" />
            <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              River Chat
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              void setThemePreference(resolvedTheme === 'dark' ? 'light' : 'dark')
            }
            aria-label="Toggle color theme"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 dark:border-[#232936] dark:text-slate-300 dark:hover:bg-[#161B24]"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4.5 w-4.5" />
            ) : (
              <Moon className="h-4.5 w-4.5" />
            )}
          </button>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-8">
          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => {
                clearFeedback();
                setMode('login');
              }}
              className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </button>
          )}

          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">
            {mode === 'login' && 'Sign in to River Chat'}
            {mode === 'signup' && 'Create your account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Choose a new password'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'login' && 'Continue your conversations and synced workspace across devices.'}
            {mode === 'signup' && 'Start chatting with real-time Gemini responses and private history.'}
            {mode === 'forgot' && 'Enter your email address and we will send you a password reset link.'}
            {mode === 'reset' && 'Enter a new password to regain access to your River Chat account.'}
          </p>

          {(mode === 'login' || mode === 'signup') && (
            <>
              <button
                type="button"
                disabled={googleSubmitting || submitting}
                onClick={() => void handleGoogleSignIn()}
                className="mt-6 flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-100 dark:hover:bg-[#1A202B]"
              >
                {googleSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#232936]" />
                <span className="text-xs text-slate-400 dark:text-slate-500">or with email</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#232936]" />
              </div>
            </>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-3 text-sm text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  autoComplete="name"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
                />
              </div>
            )}

            {mode !== 'reset' && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {mode === 'reset' ? 'New password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setMode('forgot');
                      }}
                      className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter at least 6 characters"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-11 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'signup' || mode === 'reset') && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Confirm password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {mode === 'login' && 'Sign in'}
                {mode === 'signup' && 'Create account'}
                {mode === 'forgot' && 'Send reset link'}
                {mode === 'reset' && 'Update password'}
              </span>
            </button>
          </form>

          {mode === 'login' && (
            <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
              New to River Chat?{' '}
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setMode('signup');
                }}
                className="font-medium text-teal-700 hover:underline dark:text-teal-400"
              >
                Create an account
              </button>
            </p>
          )}

          {mode === 'signup' && (
            <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setMode('login');
                }}
                className="font-medium text-teal-700 hover:underline dark:text-teal-400"
              >
                Sign in
              </button>
            </p>
          )}
        </div>

        <p className="text-center text-xs text-slate-400 lg:text-left dark:text-slate-500">
          Your conversations are scoped strictly to your authenticated account.
        </p>
      </div>
    </div>
  );
}
