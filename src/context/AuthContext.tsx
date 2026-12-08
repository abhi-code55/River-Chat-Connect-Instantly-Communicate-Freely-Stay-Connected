import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';
import { DEFAULT_USER_SETTINGS, type ThemePreference } from '../config/constants';
import {
  deleteAllUserDocuments,
  ensureUserDocuments,
  updateUserProfileDoc,
  updateUserSettingsDoc,
} from '../services/firestoreService';
import type { UserProfile, UserSettings } from '../types/chat';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  settings: UserSettings;
  authReady: boolean;
  isVerified: boolean;
  resolvedTheme: 'light' | 'dark';
  setThemePreference: (theme: ThemePreference) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  completePasswordReset: (oobCode: string, newPassword: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserSession: () => Promise<boolean>;
  updateProfileData: (updates: {
    displayName?: string;
    photoURL?: string;
    bio?: string;
  }) => Promise<void>;
  updateSettings: (
    updates: Partial<
      Pick<
        UserSettings,
        | 'theme'
        | 'language'
        | 'responseStyle'
        | 'modelId'
        | 'enterToSend'
        | 'saveHistory'
        | 'streamResponses'
        | 'customInstructions'
      >
    >
  ) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getInitialThemePref(): ThemePreference {
  try {
    const saved = localStorage.getItem('nexa_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function resolveThemeMode(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method). Use Continue with Google, or enable Email/Password in your Firebase project.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out and sign back in before completing this sensitive action.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for sign-in yet. Add this hostname in Firebase Console > Authentication > Settings > Authorized domains.';
    default:
      return err instanceof Error ? err.message : 'Authentication request failed.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings>({
    ...DEFAULT_USER_SETTINGS,
    userId: '',
    theme: getInitialThemePref(),
    createdAt: null,
    updatedAt: null,
  });
  const [authReady, setAuthReady] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveThemeMode(getInitialThemePref())
  );

  // Keep <html class="dark"> synchronized with resolvedTheme
  useEffect(() => {
    const apply = () => {
      const next = resolveThemeMode(settings.theme);
      setResolvedTheme(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    };
    apply();
    try {
      localStorage.setItem('nexa_theme', settings.theme);
    } catch {
      // ignore
    }

    if (settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => apply();
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, [settings.theme]);

  const hydrateUserDocs = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.emailVerified) {
      setProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'River User',
        photoURL: firebaseUser.photoURL || '',
        bio: '',
        createdAt: null,
        updatedAt: null,
      });
      return;
    }

    try {
      const { profile: loadedProfile, settings: loadedSettings } =
        await ensureUserDocuments(firebaseUser);
      setProfile(loadedProfile);
      setSettings(loadedSettings);
    } catch (err) {
      console.error('Failed to hydrate user documents:', err);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        setUser(firebaseUser);
        if (firebaseUser) {
          await hydrateUserDocs(firebaseUser);
        } else {
          setProfile(null);
          setSettings((prev) => ({
            ...DEFAULT_USER_SETTINGS,
            userId: '',
            theme: prev.theme,
            createdAt: null,
            updatedAt: null,
          }));
        }
        setAuthReady(true);
      },
      (err) => {
        console.error('Firebase auth state error:', err);
        setAuthReady(true);
      }
    );
    return unsubscribe;
  }, [hydrateUserDocs]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const trimmedName = name.trim().slice(0, 100);
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
      }
      await sendEmailVerification(cred.user);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const sendResetEmail = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const completePasswordReset = useCallback(async (oobCode: string, newPassword: string) => {
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const current = auth.currentUser;
    if (!current || !current.email) {
      throw new Error('No email-authenticated user found.');
    }
    try {
      const cred = EmailAuthProvider.credential(current.email, currentPassword);
      await reauthenticateWithCredential(current, cred);
      await updatePassword(current, newPassword);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const refreshUserSession = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setUser(refreshed ? ({ ...refreshed } as User) : null);
    if (refreshed?.emailVerified) {
      await hydrateUserDocs(refreshed);
      return true;
    }
    return false;
  }, [hydrateUserDocs]);

  const updateProfileData = useCallback(
    async (updates: { displayName?: string; photoURL?: string; bio?: string }) => {
      const current = auth.currentUser;
      if (!current) throw new Error('You must be signed in.');
      if (current.emailVerified) {
        await updateUserProfileDoc(current.uid, updates);
      }
      if (updates.displayName !== undefined) {
        await updateProfile(current, { displayName: updates.displayName.trim().slice(0, 100) });
      }
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: updates.displayName ?? prev.displayName,
              photoURL: updates.photoURL ?? prev.photoURL,
              bio: updates.bio ?? prev.bio,
              updatedAt: new Date(),
            }
          : prev
      );
    },
    []
  );

  const updateSettings = useCallback(
    async (
      updates: Partial<
        Pick<
          UserSettings,
          | 'theme'
          | 'language'
          | 'responseStyle'
          | 'modelId'
          | 'enterToSend'
          | 'saveHistory'
          | 'streamResponses'
          | 'customInstructions'
        >
      >
    ) => {
      setSettings((prev) => ({ ...prev, ...updates, updatedAt: new Date() }));
      const current = auth.currentUser;
      if (current && current.emailVerified) {
        await updateUserSettingsDoc(current.uid, updates);
      }
    },
    []
  );

  const setThemePreference = useCallback(
    async (theme: ThemePreference) => {
      await updateSettings({ theme });
    },
    [updateSettings]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const deleteAccount = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('You must be signed in.');
    try {
      if (current.emailVerified) {
        await deleteAllUserDocuments(current.uid);
      }
      await deleteUser(current);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        settings,
        authReady,
        isVerified: Boolean(user?.emailVerified),
        resolvedTheme,
        setThemePreference,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendResetEmail,
        completePasswordReset,
        changePassword,
        resendVerificationEmail,
        refreshUserSession,
        updateProfileData,
        updateSettings,
        logout,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
