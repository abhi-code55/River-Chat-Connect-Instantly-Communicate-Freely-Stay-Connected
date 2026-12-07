import React, { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ChatProvider } from './context/ChatContext';
import { ToastProvider } from './context/ToastContext';
import { AuthPage } from './pages/AuthPage';
import { ChatDashboard } from './pages/ChatDashboard';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

function AppRouter() {
  const { user, authReady, isVerified } = useAuth();

  const resetOobCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'resetPassword' && params.get('oobCode')) {
      return params.get('oobCode');
    }
    return null;
  }, []);

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white dark:bg-[#0E1116]">
        <BrandMark size="lg" />
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700 dark:text-teal-400" />
          <span>Loading River Chat...</span>
        </div>
      </div>
    );
  }

  if (resetOobCode) {
    return <AuthPage initialOobCode={resetOobCode} />;
  }

  if (!user) {
    return <AuthPage />;
  }

  if (!isVerified) {
    return <VerifyEmailPage />;
  }

  return (
    <ChatProvider>
      <ChatDashboard />
    </ChatProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
