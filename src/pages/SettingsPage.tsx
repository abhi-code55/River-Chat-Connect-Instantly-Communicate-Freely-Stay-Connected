import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Download,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserAvatar } from '../components/UserAvatar';
import {
  BLUEPRINT_LIMITS,
  NEXA_MODELS,
  RESPONSE_STYLES,
  SUPPORTED_LANGUAGES,
  type ModelOptionId,
  type ResponseStyleId,
  type ThemePreference,
} from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useToast } from '../context/ToastContext';
import { exportUserConversationsJson } from '../services/firestoreService';
import { createCompressedImageThumbnail } from '../utils/format';

type SettingsTab = 'profile' | 'appearance' | 'preferences' | 'privacy' | 'account';

interface SettingsPageProps {
  onBack: () => void;
}

export function SettingsPage({ onBack }: SettingsPageProps) {
  const {
    user,
    profile,
    settings,
    updateProfileData,
    updateSettings,
    changePassword,
    logout,
    deleteAccount,
  } = useAuth();
  const { clearAllConversations } = useChat();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  // Profile form state
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || user?.photoURL || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Preferences form state
  const [customInstructions, setCustomInstructions] = useState(settings.customInstructions || '');
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Data export / destructive modals
  const [exporting, setExporting] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast({ type: 'error', title: 'Please select an image file' });
      return;
    }
    const compressed = await createCompressedImageThumbnail(
      file,
      180,
      0.8,
      BLUEPRINT_LIMITS.PHOTO_URL_MAX
    );
    if (!compressed) {
      addToast({ type: 'error', title: 'Unable to process image' });
      return;
    }
    setPhotoURL(compressed);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      addToast({ type: 'error', title: 'Display name cannot be empty' });
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfileData({
        displayName: displayName.trim(),
        bio: bio.trim(),
        photoURL,
      });
      addToast({ type: 'success', title: 'Profile updated' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Could not update profile',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveCustomInstructions = async () => {
    setSavingPrefs(true);
    try {
      await updateSettings({ customInstructions });
      addToast({ type: 'success', title: 'Custom instructions saved' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      addToast({ type: 'error', title: 'New password must be at least 6 characters' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      addToast({ type: 'error', title: 'New passwords do not match' });
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      addToast({ type: 'success', title: 'Password updated successfully' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Password update failed',
        description: err instanceof Error ? err.message : 'Please verify your current password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleExportData = async () => {
    if (!user) return;
    setExporting(true);
    try {
      const json = await exportUserConversationsJson(user.uid);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `river-chat-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addToast({ type: 'success', title: 'Conversations exported as JSON' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export chat history.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleClearAll = async () => {
    setClearingAll(true);
    try {
      await clearAllConversations();
      setConfirmClearAll(false);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Could not clear history',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setClearingAll(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await deleteAccount();
      addToast({ type: 'info', title: 'Account deleted' });
    } catch (err) {
      setDeletingAccount(false);
      setConfirmDeleteAccount(false);
      addToast({
        type: 'error',
        title: 'Account deletion failed',
        description: err instanceof Error ? err.message : 'Please sign in again and retry.',
      });
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile', icon: <UserIcon className="h-4 w-4" /> },
    { id: 'appearance', label: 'Appearance & Language', icon: <Globe className="h-4 w-4" /> },
    { id: 'preferences', label: 'Chat Preferences', icon: <SlidersHorizontal className="h-4 w-4" /> },
    { id: 'privacy', label: 'Privacy & Data', icon: <Shield className="h-4 w-4" /> },
    { id: 'account', label: 'Account', icon: <KeyRound className="h-4 w-4" /> },
  ];

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-white dark:bg-[#0E1116]">
      {/* Settings top header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 sm:px-6 dark:border-[#232936]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-200 dark:hover:bg-[#1A202B]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to chat</span>
          </button>
          <h1 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Settings
          </h1>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-8 px-4 py-6 sm:px-6 md:grid-cols-12 md:py-10">
          {/* Tab navigation */}
          <nav
            aria-label="Settings sections"
            className="flex gap-1 overflow-x-auto pb-2 md:col-span-3 md:flex-col md:overflow-visible md:pb-0"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-slate-100 text-slate-900 dark:bg-[#1A202B] dark:text-slate-100'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#141820] dark:hover:text-slate-200'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Content column */}
          <div className="md:col-span-9">
            {activeTab === 'profile' && (
              <section className="space-y-6">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    User Profile
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Manage your personal profile details visible in your workspace.
                  </p>
                </div>

                <form
                  onSubmit={(e) => void handleSaveProfile(e)}
                  className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232936] dark:bg-[#141820]"
                >
                  <div className="flex flex-wrap items-center gap-4">
                    <UserAvatar
                      photoURL={photoURL}
                      displayName={displayName}
                      email={profile?.email || user?.email}
                      size="lg"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleAvatarUpload(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#1A202B] dark:text-slate-200 dark:hover:bg-[#222938]"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Change photo
                      </button>
                      {photoURL && (
                        <button
                          type="button"
                          onClick={() => setPhotoURL('')}
                          className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-[#1E2532] dark:hover:text-slate-200"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-name"
                      className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Display name
                    </label>
                    <input
                      id="settings-name"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="h-10.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-100 dark:focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-email"
                      className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Email address
                    </label>
                    <input
                      id="settings-email"
                      type="email"
                      disabled
                      value={profile?.email || user?.email || ''}
                      className="h-10.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-500 dark:border-[#232936] dark:bg-[#0E1116]/60 dark:text-slate-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-bio"
                      className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Role or short bio
                    </label>
                    <textarea
                      id="settings-bio"
                      rows={3}
                      maxLength={BLUEPRINT_LIMITS.BIO_MAX}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="e.g. Full-stack engineer focusing on TypeScript and distributed systems"
                      className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
                    />
                    <p className="mt-1 text-right font-mono text-[11px] tabular-nums text-slate-400">
                      {bio.length} / {BLUEPRINT_LIMITS.BIO_MAX}
                    </p>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                      Save profile
                    </button>
                  </div>
                </form>
              </section>
            )}

            {activeTab === 'appearance' && (
              <section className="space-y-6">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Appearance &amp; Language
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Choose your interface theme and default language for AI responses.
                  </p>
                </div>

                <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232936] dark:bg-[#141820]">
                  <div>
                    <p className="mb-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Theme
                    </p>
                    <div className="grid grid-cols-3 gap-2.5">
                      {(
                        [
                          { id: 'light', label: 'Light', icon: <Sun className="h-4 w-4" /> },
                          { id: 'dark', label: 'Dark', icon: <Moon className="h-4 w-4" /> },
                          { id: 'system', label: 'System', icon: <Monitor className="h-4 w-4" /> },
                        ] as Array<{ id: ThemePreference; label: string; icon: React.ReactNode }>
                      ).map((opt) => {
                        const selected = settings.theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void updateSettings({ theme: opt.id })}
                            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium transition-colors ${
                              selected
                                ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-200'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-300 dark:hover:bg-[#1A202B]'
                            }`}
                          >
                            {opt.icon}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-5 dark:border-[#1E2431]">
                    <label
                      htmlFor="settings-language"
                      className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Preferred response language
                    </label>
                    <select
                      id="settings-language"
                      value={settings.language}
                      onChange={(e) => {
                        void updateSettings({ language: e.target.value });
                        addToast({
                          type: 'success',
                          title: `Language set to ${e.target.value}`,
                        });
                      }}
                      className="h-10.5 w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-100 dark:focus:border-teal-500"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'preferences' && (
              <section className="space-y-6">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Chat Preferences
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Customize your default Gemini model, tone, composer shortcuts, and standing instructions.
                  </p>
                </div>

                <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232936] dark:bg-[#141820]">
                  <div>
                    <p className="mb-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Default AI model
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {NEXA_MODELS.map((model) => {
                        const selected = settings.modelId === model.id;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            onClick={() =>
                              void updateSettings({ modelId: model.id as ModelOptionId })
                            }
                            className={`rounded-xl border p-3.5 text-left transition-colors ${
                              selected
                                ? 'border-teal-700 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
                                : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#0E1116] dark:hover:bg-[#1A202B]'
                            }`}
                          >
                            <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {model.label}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                              {model.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-5 dark:border-[#1E2431]">
                    <p className="mb-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Default response style
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {RESPONSE_STYLES.map((style) => {
                        const selected = settings.responseStyle === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() =>
                              void updateSettings({ responseStyle: style.id as ResponseStyleId })
                            }
                            className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                              selected
                                ? 'border-teal-700 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
                                : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#0E1116] dark:hover:bg-[#1A202B]'
                            }`}
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {style.label}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {style.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-slate-100 pt-5 dark:border-[#1E2431]">
                    <label className="flex cursor-pointer items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          Press Enter to send
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          When disabled, use Ctrl/Cmd + Enter to send and Enter for new lines.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.enterToSend}
                        onChange={(e) => void updateSettings({ enterToSend: e.target.checked })}
                        className="h-5 w-5 rounded border-slate-300 accent-teal-700 dark:accent-teal-500"
                      />
                    </label>

                    <label className="flex cursor-pointer items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          Stream AI responses
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Display generated text progressively in real time as Gemini responds.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.streamResponses}
                        onChange={(e) =>
                          void updateSettings({ streamResponses: e.target.checked })
                        }
                        className="h-5 w-5 rounded border-slate-300 accent-teal-700 dark:accent-teal-500"
                      />
                    </label>
                  </div>

                  <div className="border-t border-slate-100 pt-5 dark:border-[#1E2431]">
                    <label
                      htmlFor="custom-instructions"
                      className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Custom instructions (applied to every conversation)
                    </label>
                    <textarea
                      id="custom-instructions"
                      rows={4}
                      maxLength={BLUEPRINT_LIMITS.CUSTOM_INSTRUCTIONS_MAX}
                      value={customInstructions}
                      onChange={(e) => setCustomInstructions(e.target.value)}
                      placeholder="e.g. Prefer TypeScript examples with strict types. Summarize key trade-offs at the end."
                      className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
                    />
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {customInstructions.length} / {BLUEPRINT_LIMITS.CUSTOM_INSTRUCTIONS_MAX}
                      </span>
                      <button
                        type="button"
                        disabled={savingPrefs}
                        onClick={() => void handleSaveCustomInstructions()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
                      >
                        {savingPrefs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Save instructions
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'privacy' && (
              <section className="space-y-6">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Privacy &amp; Data
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Control how conversations are stored, exported, or removed.
                  </p>
                </div>

                <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232936] dark:bg-[#141820]">
                  <label className="flex cursor-pointer items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Save chat history to cloud
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        When disabled, new chats stay only in your current browser tab and are never saved to Firestore.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.saveHistory}
                      onChange={(e) => {
                        void updateSettings({ saveHistory: e.target.checked });
                        addToast({
                          type: 'info',
                          title: e.target.checked
                            ? 'Cloud chat history enabled'
                            : 'Private ephemeral mode enabled',
                        });
                      }}
                      className="h-5 w-5 rounded border-slate-300 accent-teal-700 dark:accent-teal-500"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5 dark:border-[#1E2431]">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Export conversation archive
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Download all your saved conversations and messages as a portable JSON file.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={() => void handleExportData()}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-[#262E3D] dark:bg-[#1A202B] dark:text-slate-200 dark:hover:bg-[#222938]"
                    >
                      {exporting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Export JSON
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5 dark:border-[#1E2431]">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Clear all saved conversations
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Permanently delete every conversation and message in your history.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                    >
                      <Trash2 className="h-4 w-4" />
                      Clear all chats
                    </button>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'account' && (
              <section className="space-y-6">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Account Management
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Manage authentication security, active session, and account deletion.
                  </p>
                </div>

                {hasPasswordProvider && (
                  <form
                    onSubmit={(e) => void handleChangePassword(e)}
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232936] dark:bg-[#141820]"
                  >
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Change password
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="cur-pw"
                          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Current password
                        </label>
                        <input
                          id="cur-pw"
                          type="password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="new-pw"
                          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          New password
                        </label>
                        <input
                          id="new-pw"
                          type="password"
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="confirm-pw"
                          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Confirm new password
                        </label>
                        <input
                          id="confirm-pw"
                          type="password"
                          required
                          minLength={6}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="inline-flex h-9.5 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
                      >
                        {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Update password
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232936] dark:bg-[#141820]">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Sign out of this device
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Signed in as {profile?.email || user?.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#1A202B] dark:text-slate-200 dark:hover:bg-[#222938]"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5 dark:border-[#1E2431]">
                    <div>
                      <p className="text-sm font-medium text-red-600 dark:text-red-400">
                        Delete account permanently
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Permanently removes your profile, settings, all conversations, and authentication credentials.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(true)}
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete account
                    </button>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all saved conversations?"
        description="This permanently deletes every conversation and message in your River Chat account. This action cannot be undone."
        confirmLabel="Clear all chats"
        destructive
        loading={clearingAll}
        onConfirm={handleClearAll}
        onCancel={() => setConfirmClearAll(false)}
      />

      <ConfirmDialog
        open={confirmDeleteAccount}
        title="Delete your River Chat account?"
        description="All conversations, messages, settings, and profile information will be permanently erased. This cannot be reversed."
        confirmLabel="Delete permanently"
        destructive
        loading={deletingAccount}
        onConfirm={handleDeleteAccount}
        onCancel={() => setConfirmDeleteAccount(false)}
      />
    </div>
  );
}
