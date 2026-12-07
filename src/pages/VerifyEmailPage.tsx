import React, { useState } from 'react';
import { Loader2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function VerifyEmailPage() {
  const { user, resendVerificationEmail, refreshUserSession, logout } = useAuth();
  const { addToast } = useToast();
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleResend = async () => {
    setResending(true);
    try {
      await resendVerificationEmail();
      addToast({
        type: 'success',
        title: 'Verification email sent',
        description: `Check ${user?.email || 'your inbox'} for the confirmation link.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Could not resend email',
        description: err instanceof Error ? err.message : 'Please try again shortly.',
      });
    } finally {
      setResending(false);
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      const verified = await refreshUserSession();
      if (verified) {
        addToast({ type: 'success', title: 'Email verified — welcome to River Chat' });
      } else {
        addToast({
          type: 'info',
          title: 'Still waiting for verification',
          description: 'Open the link in your inbox, then click this button again.',
        });
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6 py-12 dark:bg-[#0E1116]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 dark:border-[#232936] dark:bg-[#141820]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              River Chat
            </span>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        <div className="mt-6 flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
          <MailCheck className="h-5 w-5" />
        </div>

        <h1 className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Verify your email address
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          We sent a verification link to{' '}
          <span className="font-medium text-slate-900 dark:text-slate-100">{user?.email}</span>.
          Verify your email to unlock private cloud chat sync and Gemini AI conversations.
        </p>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheck()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {checking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>I&apos;ve verified my email</span>
          </button>

          <button
            type="button"
            disabled={resending}
            onClick={() => void handleResend()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-[#262E3D] dark:bg-[#1A202B] dark:text-slate-200 dark:hover:bg-[#222938]"
          >
            {resending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Resend verification email</span>
          </button>
        </div>
      </div>
    </div>
  );
}
