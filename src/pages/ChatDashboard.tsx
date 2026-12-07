import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  ChevronDown,
  Download,
  Eraser,
  Menu,
  PanelLeft,
  SlidersHorizontal,
} from 'lucide-react';
import { ChatInput } from '../components/ChatInput';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MessageItem } from '../components/MessageItem';
import { Sidebar } from '../components/Sidebar';
import { WelcomeScreen } from '../components/WelcomeScreen';
import {
  NEXA_MODELS,
  RESPONSE_STYLES,
  type ModelOptionId,
  type ResponseStyleId,
} from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useToast } from '../context/ToastContext';
import type { Conversation } from '../types/chat';
import { buildMarkdownFilename, formatConversationAsMarkdown } from '../utils/format';
import { SettingsPage } from './SettingsPage';

export function ChatDashboard() {
  const { user, profile, settings } = useAuth();
  const { addToast } = useToast();
  const {
    activeConversation,
    messages,
    activeModel,
    activeStyle,
    isGenerating,
    isLoadingMessages,
    setActiveModel,
    setActiveStyle,
    sendMessage,
    stopGeneration,
    regenerateMessage,
    editAndResendMessage,
    deleteMessage,
    clearActiveConversation,
    deleteConversation,
  } = useChat();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [view, setView] = useState<'chat' | 'settings'>('chat');
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Confirm dialogs
  const [conversationToDelete, setConversationToDelete] = useState<Conversation | null>(null);
  const [deletingConv, setDeletingConv] = useState(false);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const isAutoScrollPinnedRef = useRef(true);
  const prevMessageCountRef = useRef(0);
  const prevConversationIdRef = useRef<string | null>(null);

  const activeModelMeta = NEXA_MODELS.find((m) => m.id === activeModel) || NEXA_MODELS[0];
  const activeStyleMeta = RESPONSE_STYLES.find((s) => s.id === activeStyle) || RESPONSE_STYLES[0];
  const firstName = (profile?.displayName || user?.displayName || '').split(' ')[0] || '';

  // Close model/style popover on outside click
  useEffect(() => {
    if (!modelPopoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setModelPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [modelPopoverOpen]);

  const anchorToBottom = (behavior: ScrollBehavior = 'auto') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (behavior === 'smooth') {
      bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  // Re-pin to bottom when switching conversations or when a new user turn is added
  useEffect(() => {
    const convId = activeConversation?.id ?? null;
    if (convId !== prevConversationIdRef.current) {
      prevConversationIdRef.current = convId;
      isAutoScrollPinnedRef.current = true;
      setShowScrollBottom(false);
    }

    const lastMessage = messages[messages.length - 1];
    if (messages.length > prevMessageCountRef.current && lastMessage?.role === 'user') {
      isAutoScrollPinnedRef.current = true;
      setShowScrollBottom(false);
    }
    prevMessageCountRef.current = messages.length;

    if (isAutoScrollPinnedRef.current) {
      const rafId = window.requestAnimationFrame(() => {
        anchorToBottom(isGenerating ? 'auto' : 'smooth');
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [activeConversation?.id, messages, isGenerating]);

  // Keep anchored during streaming even as code blocks, tables, or markdown resize
  useEffect(() => {
    const listEl = messageListRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (isAutoScrollPinnedRef.current) {
        anchorToBottom('auto');
      }
    });
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [messages.length, isLoadingMessages]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom <= 80;
    isAutoScrollPinnedRef.current = isNearBottom;
    setShowScrollBottom(distanceFromBottom > 160);
  };

  const scrollToBottom = () => {
    isAutoScrollPinnedRef.current = true;
    setShowScrollBottom(false);
    anchorToBottom('smooth');
  };

  const handleConfirmDeleteConversation = async () => {
    if (!conversationToDelete) return;
    setDeletingConv(true);
    try {
      await deleteConversation(conversationToDelete.id);
      setConversationToDelete(null);
    } finally {
      setDeletingConv(false);
    }
  };

  const handleConfirmClearChat = async () => {
    setClearingChat(true);
    try {
      await clearActiveConversation();
      setConfirmClearChat(false);
    } finally {
      setClearingChat(false);
    }
  };

  const handleExamplePrompt = async (prompt: string, recommendedStyle: ResponseStyleId) => {
    await setActiveStyle(recommendedStyle);
    await sendMessage(prompt, []);
  };

  const handleExportMarkdown = () => {
    if (messages.length === 0) return;
    const markdown = formatConversationAsMarkdown({
      title: activeConversation?.title,
      messages,
      modelId: activeModel,
      responseStyle: activeStyle,
      userDisplayName: profile?.displayName || user?.displayName,
    });
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildMarkdownFilename(activeConversation?.title);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    addToast({
      type: 'success',
      title: 'Chat exported as Markdown',
    });
  };

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-white dark:bg-[#0E1116]">
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        desktopCollapsed={desktopSidebarCollapsed}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onOpenSettings={() => setView('settings')}
        onRequestDeleteConversation={(conv) => setConversationToDelete(conv)}
      />

      {view === 'settings' ? (
        <SettingsPage onBack={() => setView('chat')} />
      ) : (
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top workspace bar */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-5 dark:border-[#232936] dark:bg-[#0E1116]">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open chat history sidebar"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-300 dark:hover:bg-[#1A202B]"
              >
                <Menu className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setDesktopSidebarCollapsed((prev) => !prev)}
                aria-label={desktopSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex dark:text-slate-400 dark:hover:bg-[#1A202B] dark:hover:text-slate-100"
              >
                <PanelLeft className="h-4.5 w-4.5" />
              </button>

              {/* Model & Style Selector Popover */}
              <div ref={popoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => setModelPopoverOpen((prev) => !prev)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-slate-900 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-[#1A202B]"
                >
                  <span className="font-display font-semibold">{activeModelMeta.label}</span>
                  <span className="hidden text-xs text-slate-400 sm:inline" aria-hidden="true">
                    &middot;
                  </span>
                  <span className="hidden text-xs font-normal text-slate-500 sm:inline dark:text-slate-400">
                    {activeStyleMeta.label}
                  </span>
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </button>

                {modelPopoverOpen && (
                  <div className="absolute top-11 left-0 z-30 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-[#262E3D] dark:bg-[#141820]">
                    <p className="px-1.5 pb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Model
                    </p>
                    <div className="space-y-1">
                      {NEXA_MODELS.map((m) => {
                        const selected = m.id === activeModel;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              void setActiveModel(m.id as ModelOptionId);
                            }}
                            className={`flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                              selected
                                ? 'bg-slate-100 dark:bg-[#1E2532]'
                                : 'hover:bg-slate-50 dark:hover:bg-[#1A202B]'
                            }`}
                          >
                            <div>
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {m.label}
                              </p>
                              <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">
                                {m.description}
                              </p>
                            </div>
                            {selected && (
                              <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-3 dark:border-[#1E2431]">
                      <div className="flex items-center gap-1.5 px-1.5 pb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Response style</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {RESPONSE_STYLES.map((s) => {
                          const selected = s.id === activeStyle;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                void setActiveStyle(s.id as ResponseStyleId);
                                setModelPopoverOpen(false);
                              }}
                              className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                                selected
                                  ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                                  : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-[#262E3D] dark:text-slate-300 dark:hover:bg-[#1A202B]'
                              }`}
                            >
                              {s.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {activeConversation && (
                <span className="hidden truncate text-sm text-slate-400 md:inline dark:text-slate-500">
                  / {activeConversation.title}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {messages.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleExportMarkdown}
                    title="Export chat as Markdown"
                    aria-label="Export chat as Markdown"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium whitespace-nowrap text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-300 dark:hover:bg-[#1A202B]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Export .md</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setConfirmClearChat(true)}
                    title="Clear conversation"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium whitespace-nowrap text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-300 dark:hover:bg-[#1A202B]"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Clear chat</span>
                  </button>
                </>
              )}
            </div>
          </header>

          {/* Scrollable message area */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto"
          >
            {isLoadingMessages ? (
              <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="space-y-2.5">
                    <div className="h-4 w-28 animate-pulse rounded bg-slate-200/80 dark:bg-[#1E2430]" />
                    <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-[#141820]" />
                  </div>
                ))}
              </div>
            ) : messages.length === 0 ? (
              <WelcomeScreen
                firstName={firstName}
                activeStyle={activeStyle}
                saveHistory={settings.saveHistory}
                onSelectStyle={setActiveStyle}
                onSelectPrompt={handleExamplePrompt}
              />
            ) : (
              <div ref={messageListRef} className="flex-1 pt-4 pb-8">
                {messages.map((msg) => (
                  <MessageItem
                    key={msg.id}
                    message={msg}
                    userPhotoURL={profile?.photoURL || user?.photoURL}
                    userDisplayName={profile?.displayName || user?.displayName}
                    userEmail={profile?.email || user?.email}
                    isGenerating={isGenerating}
                    onEditAndResend={editAndResendMessage}
                    onRegenerate={regenerateMessage}
                    onDelete={deleteMessage}
                  />
                ))}
                <div ref={bottomAnchorRef} className="h-2" />
              </div>
            )}
          </div>

          {/* Floating scroll-to-bottom button */}
          {showScrollBottom && messages.length > 0 && (
            <button
              type="button"
              onClick={scrollToBottom}
              aria-label="Scroll to latest message"
              className="absolute right-1/2 bottom-28 z-20 inline-flex h-9 w-9 translate-x-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-[#2A3242] dark:bg-[#161B24] dark:text-slate-300 dark:hover:bg-[#1E2532]"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          )}

          {/* Bottom Composer */}
          <div className="shrink-0 bg-gradient-to-t from-white via-white to-white/80 dark:from-[#0E1116] dark:via-[#0E1116] dark:to-[#0E1116]/80">
            <ChatInput
              isGenerating={isGenerating}
              enterToSend={settings.enterToSend}
              language={settings.language}
              onSend={sendMessage}
              onStop={stopGeneration}
            />
          </div>
        </main>
      )}

      <ConfirmDialog
        open={Boolean(conversationToDelete)}
        title="Delete this conversation?"
        description={`"${conversationToDelete?.title || ''}" and all of its messages will be permanently removed.`}
        confirmLabel="Delete"
        destructive
        loading={deletingConv}
        onConfirm={handleConfirmDeleteConversation}
        onCancel={() => setConversationToDelete(null)}
      />

      <ConfirmDialog
        open={confirmClearChat}
        title="Clear conversation messages?"
        description="All messages in this conversation will be permanently deleted, leaving a blank thread."
        confirmLabel="Clear messages"
        destructive
        loading={clearingChat}
        onConfirm={handleConfirmClearChat}
        onCancel={() => setConfirmClearChat(false)}
      />
    </div>
  );
}
