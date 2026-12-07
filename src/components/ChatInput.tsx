import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  FileCode,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Square,
  X,
} from 'lucide-react';
import { BLUEPRINT_LIMITS } from '../config/constants';
import { useSpeechToText } from '../hooks/useSpeechToText';
import { uploadAttachmentFile } from '../services/apiService';
import type { PendingAttachment } from '../types/chat';
import { createCompressedImageThumbnail, formatFileSize, generateSafeId } from '../utils/format';
import { useToast } from '../context/ToastContext';

interface ChatInputProps {
  disabled?: boolean;
  isGenerating: boolean;
  enterToSend: boolean;
  language?: string;
  onSend: (text: string, attachments: PendingAttachment[]) => Promise<void>;
  onStop: () => void;
}

const LANGUAGE_TO_BCP47: Record<string, string> = {
  English: 'en-US',
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Hindi: 'hi-IN',
  Japanese: 'ja-JP',
  'Mandarin Chinese': 'zh-CN',
  Portuguese: 'pt-BR',
  Arabic: 'ar-SA',
  Korean: 'ko-KR',
  Italian: 'it-IT',
};

export function ChatInput({
  disabled = false,
  isGenerating,
  enterToSend,
  language = 'English',
  onSend,
  onStop,
}: ChatInputProps) {
  const { addToast } = useToast();
  const [value, setValue] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const bcp47 = LANGUAGE_TO_BCP47[language] || 'en-US';
  const { isSupported: speechSupported, isListening, startListening, stopListening } =
    useSpeechToText(bcp47);

  // Auto-resize multiline textarea up to 180px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = BLUEPRINT_LIMITS.MAX_ATTACHMENTS - attachments.length;
    if (remainingSlots <= 0) {
      addToast({
        type: 'info',
        title: `Up to ${BLUEPRINT_LIMITS.MAX_ATTACHMENTS} attachments allowed per message`,
      });
      return;
    }

    const toUpload = files.slice(0, remainingSlots);
    setIsUploading(true);

    try {
      for (const file of toUpload) {
        if (file.size > BLUEPRINT_LIMITS.MAX_UPLOAD_BYTES) {
          addToast({
            type: 'error',
            title: `${file.name} is too large`,
            description: 'Maximum attachment size is 8 MB.',
          });
          continue;
        }

        const uploaded = await uploadAttachmentFile(file);
        const previewDataUrl =
          uploaded.kind === 'image' ? await createCompressedImageThumbnail(file) : '';

        setAttachments((prev) => [
          ...prev,
          {
            id: generateSafeId('att'),
            name: uploaded.name,
            mimeType: uploaded.mimeType,
            size: uploaded.size,
            kind: uploaded.kind,
            inlineBase64: uploaded.inlineBase64,
            extractedText: uploaded.extractedText,
            previewDataUrl,
          },
        ]);
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Attachment upload failed',
        description: err instanceof Error ? err.message : 'Unable to upload file.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async () => {
    if (disabled || isGenerating || isUploading) return;
    const trimmed = value.trim();
    if (!trimmed && attachments.length === 0) return;

    if (isListening) stopListening();

    const textToSend = trimmed;
    const filesToSend = attachments;
    setValue('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    await onSend(textToSend, filesToSend);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      if (enterToSend && !e.shiftKey) {
        e.preventDefault();
        void handleSubmit();
      } else if (!enterToSend && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void handleSubmit();
      }
    }
  };

  const toggleVoice = () => {
    if (!speechSupported) {
      addToast({
        type: 'info',
        title: 'Voice input unavailable',
        description: 'Speech-to-text is not supported in this browser.',
      });
      return;
    }
    if (isListening) {
      stopListening();
      return;
    }
    startListening(
      (transcript) => {
        setValue((prev) => (prev ? `${prev} ${transcript}` : transcript));
      },
      (errMsg) => {
        addToast({ type: 'error', title: 'Voice input', description: errMsg });
      }
    );
  };

  const canSend = Boolean((value.trim() || attachments.length > 0) && !disabled && !isUploading);

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pt-2 pb-3 sm:px-6 sm:pb-5">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm transition-colors focus-within:border-teal-600/60 dark:border-[#262E3D] dark:bg-[#141820] dark:focus-within:border-teal-500/60">
        {/* Pending attachment previews */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-slate-100 px-3.5 pt-3 pb-2.5 dark:border-[#1E2431]">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pr-7 dark:border-[#262E3D] dark:bg-[#1A202B]"
              >
                {att.kind === 'image' && att.previewDataUrl ? (
                  <img
                    src={att.previewDataUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                    {att.kind === 'pdf' ? (
                      <FileText className="h-4 w-4" />
                    ) : (
                      <FileCode className="h-4 w-4" />
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="max-w-32 truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                    {att.name}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {formatFileSize(att.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachment(att.id)}
                  aria-label={`Remove ${att.name}`}
                  className="absolute top-1 right-1 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Textarea row */}
        <div className="px-3.5 pt-3 pb-1.5">
          <textarea
            ref={textareaRef}
            value={value}
            disabled={disabled}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={
              isListening
                ? 'Listening... speak your prompt'
                : 'Ask River Chat anything, attach an image or file, or paste code...'
            }
            aria-label="Message River Chat"
            className="max-h-44 w-full resize-none bg-transparent text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-50 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        {/* Action toolbar */}
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.sql,.yaml,.yml,.xml"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={disabled || isUploading || isGenerating}
              onClick={() => fileInputRef.current?.click()}
              title="Attach image, PDF, or text file"
              aria-label="Attach image, PDF, or text file"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-[#1F2633] dark:hover:text-slate-100"
            >
              {isUploading ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin text-teal-600 dark:text-teal-400" />
              ) : (
                <Paperclip className="h-4.5 w-4.5" />
              )}
            </button>

            <button
              type="button"
              disabled={disabled || isGenerating}
              onClick={toggleVoice}
              title={
                speechSupported
                  ? isListening
                    ? 'Stop voice input'
                    : 'Voice input (speech-to-text)'
                  : 'Speech-to-text unsupported in this browser'
              }
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors disabled:opacity-40 ${
                isListening
                  ? 'bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-400'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-[#1F2633] dark:hover:text-slate-100'
              }`}
            >
              {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
            </button>

            {(value.length > 0 || attachments.length > 0) && !isGenerating && (
              <button
                type="button"
                onClick={() => {
                  setValue('');
                  setAttachments([]);
                }}
                title="Clear input"
                aria-label="Clear input"
                className="inline-flex h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-[#1F2633] dark:hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-400 sm:inline dark:text-slate-500">
              {enterToSend ? 'Enter to send · Shift+Enter for newline' : 'Ctrl/Cmd+Enter to send'}
            </span>
            {isGenerating ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating response"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={() => void handleSubmit()}
                aria-label="Send message"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white transition-colors hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 dark:bg-teal-600 dark:hover:bg-teal-500 dark:disabled:bg-[#232A38] dark:disabled:text-slate-600"
              >
                <ArrowUp className="h-4.5 w-4.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
