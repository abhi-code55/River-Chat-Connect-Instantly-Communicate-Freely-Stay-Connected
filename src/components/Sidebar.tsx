import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import type { Conversation } from '../types/chat';
import { groupConversations } from '../utils/format';
import { BrandMark } from './BrandMark';
import { UserAvatar } from './UserAvatar';

interface SidebarProps {
  mobileOpen: boolean;
  desktopCollapsed: boolean;
  onCloseMobile: () => void;
  onOpenSettings: () => void;
  onRequestDeleteConversation: (conversation: Conversation) => void;
}

function HighlightedText({ text, tokens }: { text: string; tokens: string[] }) {
  if (!tokens.length || !text) return <>{text}</>;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean);
  if (!escaped.length) return <>{text}</>;
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = tokens.some((t) => part.toLowerCase() === t.toLowerCase());
        return isMatch ? (
          <mark
            key={idx}
            className="rounded-xs bg-teal-100 px-0.5 text-teal-900 dark:bg-teal-900/60 dark:text-teal-200"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
}

export function Sidebar({
  mobileOpen,
  desktopCollapsed,
  onCloseMobile,
  onOpenSettings,
  onRequestDeleteConversation,
}: SidebarProps) {
  const { profile, user, resolvedTheme, setThemePreference, logout } = useAuth();
  const {
    conversations,
    activeConversationId,
    isLoadingConversations,
    searchQuery,
    setSearchQuery,
    createNewChat,
    selectConversation,
    renameConversation,
    togglePinConversation,
  } = useChat();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchTokens = useMemo(
    () =>
      searchQuery
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [searchQuery]
  );

  const filteredConversations = useMemo(() => {
    if (searchTokens.length === 0) return conversations;
    return conversations.filter((c) => {
      const haystack = `${c.title} ${c.lastMessagePreview}`.toLowerCase();
      return searchTokens.every((token) => haystack.includes(token));
    });
  }, [conversations, searchTokens]);

  const groups = useMemo(
    () => groupConversations(filteredConversations),
    [filteredConversations]
  );

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const commitRename = async (convId: string) => {
    const trimmed = editTitle.trim();
    setEditingId(null);
    if (!trimmed) return;
    await renameConversation(convId, trimmed);
  };

  const handleToggleTheme = () => {
    void setThemePreference(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  const sidebarBody = (
    <div className="flex h-full w-full flex-col border-r border-slate-200 bg-[#F7F8FA] dark:border-[#232936] dark:bg-[#141820]">
      {/* Brand + New chat */}
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={() => {
            createNewChat();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none"
        >
          <BrandMark size="sm" />
          <span className="font-display text-base font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-slate-100">
            River Chat
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 lg:hidden dark:text-slate-400 dark:hover:bg-[#1F2633] dark:hover:text-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={() => {
            createNewChat();
            onCloseMobile();
          }}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
        >
          <Plus className="h-4 w-4" />
          <span>New chat</span>
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                setSearchQuery('');
              }
            }}
            placeholder="Search chats (Ctrl+K)"
            aria-label="Search conversation history"
            className="h-9.5 w-full rounded-lg border border-slate-200 bg-white pr-8 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#232936] dark:bg-[#0E1116] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {searchTokens.length > 0 && (
          <p className="mt-1.5 px-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {filteredConversations.length}{' '}
            {filteredConversations.length === 1 ? 'conversation' : 'conversations'} found
          </p>
        )}
      </div>

      {/* History list */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-4">
        {isLoadingConversations ? (
          <div className="space-y-2 px-1.5 pt-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-lg bg-slate-200/70 dark:bg-[#1E2430]"
              />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <MessageSquare className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-600" />
            <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              {searchQuery ? 'No matching chats' : 'No conversations yet'}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {searchQuery
                ? 'Try different keywords or clear your filter.'
                : 'Start a conversation and it will be saved here.'}
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#0E1116] dark:text-slate-200 dark:hover:bg-[#1A202B]"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {group.label}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    const isEditingThis = editingId === conv.id;

                    return (
                      <li key={conv.id}>
                        {isEditingThis ? (
                          <div className="flex items-center gap-1 rounded-lg border border-teal-600 bg-white px-2 py-1 dark:border-teal-500 dark:bg-[#0E1116]">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void commitRename(conv.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              autoFocus
                              maxLength={120}
                              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 focus:outline-none dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => void commitRename(conv.id)}
                              aria-label="Save title"
                              className="rounded p-1 text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/50"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel rename"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div
                            className={`group flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors ${
                              isActive
                                ? 'bg-slate-200/80 text-slate-900 dark:bg-[#1E2532] dark:text-slate-100'
                                : 'text-slate-700 hover:bg-slate-200/50 dark:text-slate-300 dark:hover:bg-[#1A202B]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                selectConversation(conv.id);
                                onCloseMobile();
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block truncate text-sm font-medium">
                                <HighlightedText text={conv.title} tokens={searchTokens} />
                              </span>
                              {searchTokens.length > 0 && conv.lastMessagePreview && (
                                <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                                  <HighlightedText
                                    text={conv.lastMessagePreview}
                                    tokens={searchTokens}
                                  />
                                </span>
                              )}
                            </button>

                            <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                              <button
                                type="button"
                                onClick={() => void togglePinConversation(conv.id, !conv.isPinned)}
                                title={conv.isPinned ? 'Unpin' : 'Pin'}
                                aria-label={conv.isPinned ? 'Unpin conversation' : 'Pin conversation'}
                                className="rounded p-1 text-slate-400 hover:bg-slate-300/60 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                              >
                                {conv.isPinned ? (
                                  <PinOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Pin className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => startRename(conv)}
                                title="Rename"
                                aria-label="Rename conversation"
                                className="rounded p-1 text-slate-400 hover:bg-slate-300/60 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestDeleteConversation(conv)}
                                title="Delete"
                                aria-label="Delete conversation"
                                className="rounded p-1 text-slate-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom account bar */}
      <div className="border-t border-slate-200 p-3 dark:border-[#232936]">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-slate-200/70 dark:hover:bg-[#1E2532]"
          >
            <UserAvatar
              photoURL={profile?.photoURL || user?.photoURL}
              displayName={profile?.displayName || user?.displayName}
              email={profile?.email || user?.email}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                {profile?.displayName || user?.displayName || 'River User'}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {profile?.email || user?.email || ''}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={handleToggleTheme}
              title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1E2532] dark:hover:text-slate-100"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onCloseMobile();
              }}
              title="Settings"
              aria-label="Open settings"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1E2532] dark:hover:text-slate-100"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          desktopCollapsed ? 'w-0 overflow-hidden' : 'w-[276px]'
        }`}
      >
        <div className="h-full w-[276px]">{sidebarBody}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[82vw] max-w-[300px] shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
