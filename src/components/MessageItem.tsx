import React, { useState } from 'react';
import {
  Check,
  Copy,
  FileCode,
  FileText,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { NEXA_MODELS, RESPONSE_STYLES } from '../config/constants';
import type { ChatMessage } from '../types/chat';
import { formatFileSize, formatTimestamp } from '../utils/format';
import { BrandMark } from './BrandMark';
import { MarkdownRenderer } from './MarkdownRenderer';
import { UserAvatar } from './UserAvatar';

interface MessageItemProps {
  message: ChatMessage;
  userPhotoURL?: string | null;
  userDisplayName?: string | null;
  userEmail?: string | null;
  isGenerating: boolean;
  onEditAndResend: (messageId: string, newContent: string) => Promise<void>;
  onRegenerate: (messageId: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
}

export function MessageItem({
  message,
  userPhotoURL,
  userDisplayName,
  userEmail,
  isGenerating,
  onEditAndResend,
  onRegenerate,
  onDelete,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.content);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const isUser = message.role === 'user';
  const modelMeta = NEXA_MODELS.find((m) => m.id === message.modelId);
  const styleMeta = RESPONSE_STYLES.find((s) => s.id === message.responseStyle);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveEdit = async () => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    setIsSavingEdit(true);
    try {
      setIsEditing(false);
      await onEditAndResend(message.id, trimmed);
    } finally {
      setIsSavingEdit(false);
    }
  };

  if (isUser) {
    return (
      <div className="group mx-auto flex w-full max-w-3xl justify-end px-4 py-3 sm:px-6">
        <div className="flex max-w-[90%] flex-col items-end sm:max-w-[82%]">
          {/* Attached files / images */}
          {message.attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap justify-end gap-2">
              {message.attachments.map((att, index) => (
                <div
                  key={`${att.name}_${index}`}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-[#262E3D] dark:bg-[#161B24]"
                >
                  {att.kind === 'image' && att.previewDataUrl ? (
                    <div className="flex flex-col">
                      <img
                        src={att.previewDataUrl}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="h-28 w-36 object-cover"
                      />
                      <span className="max-w-36 truncate px-2 py-1 text-[11px] text-slate-600 dark:text-slate-400">
                        {att.name}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
                      {att.kind === 'pdf' ? (
                        <FileText className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                      ) : (
                        <FileCode className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                      )}
                      <div className="min-w-0">
                        <p className="max-w-44 truncate font-medium">{att.name}</p>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {formatFileSize(att.size)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {isEditing ? (
            <div className="w-full min-w-[280px] rounded-2xl border border-slate-300 bg-white p-3 shadow-sm sm:min-w-[420px] dark:border-[#2E384B] dark:bg-[#161B24]">
              <textarea
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                rows={4}
                className="w-full resize-y rounded-lg bg-transparent text-sm leading-relaxed text-slate-900 focus:outline-none dark:text-slate-100"
                autoFocus
              />
              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft(message.content);
                    setIsEditing(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-[#262E3D] dark:text-slate-300 dark:hover:bg-[#1E2532]"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!editDraft.trim() || isSavingEdit}
                  onClick={() => void handleSaveEdit()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  Save &amp; Resend
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <div className="rounded-2xl rounded-tr-sm bg-slate-100 px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap text-slate-900 dark:bg-[#1A202B] dark:text-slate-100">
                {message.content || (message.attachments.length > 0 ? 'Sent attachment(s)' : '')}
              </div>
              <div className="mt-1 hidden sm:block">
                <UserAvatar
                  photoURL={userPhotoURL}
                  displayName={userDisplayName}
                  email={userEmail}
                  size="sm"
                />
              </div>
            </div>
          )}

          {/* Unboxed metadata & actions */}
          {!isEditing && (
            <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono text-[11px] tabular-nums">
                {formatTimestamp(message.createdAt)}
              </span>
              {message.edited && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span>Edited</span>
                </>
              )}
              <div className="ml-1 flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  title="Copy message"
                  aria-label="Copy message"
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setEditDraft(message.content);
                    setIsEditing(true);
                  }}
                  title="Edit and resend"
                  aria-label="Edit and resend message"
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void onDelete(message.id)}
                  title="Delete message"
                  aria-label="Delete message"
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Assistant Message
  const isWaitingForFirstChunk = Boolean(message.isStreaming && !message.content);

  return (
    <div className="group mx-auto w-full max-w-3xl px-4 py-4 sm:px-6">
      <div className="flex items-start gap-3.5">
        <div className="mt-0.5 shrink-0">
          <BrandMark size="sm" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
              River Chat
            </span>
            {modelMeta && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span>{modelMeta.shortLabel}</span>
              </>
            )}
            {styleMeta && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span>{styleMeta.label}</span>
              </>
            )}
            {message.createdAt && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {formatTimestamp(message.createdAt)}
                </span>
              </>
            )}
          </div>

          {isWaitingForFirstChunk ? (
            <div className="flex items-center gap-2 py-2 text-sm text-slate-500 dark:text-slate-400">
              <span className="inline-flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-600 [animation-delay:-0.2s] dark:bg-teal-400" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-600 [animation-delay:-0.1s] dark:bg-teal-400" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-600 dark:bg-teal-400" />
              </span>
              <span>Thinking...</span>
            </div>
          ) : (
            <MarkdownRenderer content={message.content} isStreaming={message.isStreaming} />
          )}

          {!message.isStreaming && (
            <div className="mt-2.5 flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1A202B] dark:hover:text-slate-100"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void onRegenerate(message.id)}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-[#1A202B] dark:hover:text-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void onDelete(message.id)}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
