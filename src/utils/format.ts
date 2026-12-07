import { NEXA_MODELS, RESPONSE_STYLES } from '../config/constants';
import type { ChatMessage, Conversation } from '../types/chat';

export function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function formatTimestamp(date: Date | null): string {
  if (!date) return '';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeDate(date: Date | null): string {
  if (!date) return 'Just now';
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface ConversationGroup {
  label: string;
  items: Conversation[];
}

export function groupConversations(conversations: Conversation[]): ConversationGroup[] {
  const pinned: Conversation[] = [];
  const today: Conversation[] = [];
  const yesterday: Conversation[] = [];
  const last7Days: Conversation[] = [];
  const older: Conversation[] = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOf7Days = startOfToday - 7 * 24 * 60 * 60 * 1000;

  for (const conv of conversations) {
    if (conv.isPinned) {
      pinned.push(conv);
      continue;
    }
    const ts = conv.updatedAt?.getTime() ?? conv.createdAt?.getTime() ?? now.getTime();
    if (ts >= startOfToday) {
      today.push(conv);
    } else if (ts >= startOfYesterday) {
      yesterday.push(conv);
    } else if (ts >= startOf7Days) {
      last7Days.push(conv);
    } else {
      older.push(conv);
    }
  }

  const groups: ConversationGroup[] = [];
  if (pinned.length) groups.push({ label: 'Pinned', items: pinned });
  if (today.length) groups.push({ label: 'Today', items: today });
  if (yesterday.length) groups.push({ label: 'Yesterday', items: yesterday });
  if (last7Days.length) groups.push({ label: 'Previous 7 days', items: last7Days });
  if (older.length) groups.push({ label: 'Earlier', items: older });
  return groups;
}

export function sanitizeHref(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  return undefined;
}

export async function createCompressedImageThumbnail(
  file: File,
  maxDim = 160,
  quality = 0.72,
  maxChars = 24000
): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl.length <= maxChars ? dataUrl : '');
      };
      img.onerror = () => resolve('');
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        resolve('');
      }
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || 'R').trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function buildMarkdownFilename(title?: string | null): string {
  const slug = (title || 'river-chat')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const datePart = new Date().toISOString().slice(0, 10);
  return `${slug || 'river-chat'}-${datePart}.md`;
}

export function formatConversationAsMarkdown(params: {
  title?: string | null;
  messages: ChatMessage[];
  modelId?: string;
  responseStyle?: string;
  userDisplayName?: string | null;
}): string {
  const heading = (params.title || 'River Chat Conversation').trim();
  const exportedAt = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());

  const modelLabel =
    NEXA_MODELS.find((m) => m.id === params.modelId)?.label || params.modelId || 'River Standard';
  const styleLabel =
    RESPONSE_STYLES.find((s) => s.id === params.responseStyle)?.label ||
    params.responseStyle ||
    'Balanced';

  const lines: string[] = [
    `# ${heading}`,
    '',
    `- **Exported:** ${exportedAt}`,
    `- **Model:** ${modelLabel}`,
    `- **Style:** ${styleLabel}`,
    `- **Messages:** ${params.messages.length}`,
    '',
    '---',
    '',
  ];

  const userLabel = params.userDisplayName?.trim() || 'You';

  for (const msg of params.messages) {
    const author = msg.role === 'user' ? userLabel : 'River Chat';
    const timeStr = msg.createdAt
      ? new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(
          msg.createdAt
        )
      : '';
    const msgModel =
      msg.role === 'assistant' && msg.modelId
        ? NEXA_MODELS.find((m) => m.id === msg.modelId)?.shortLabel || msg.modelId
        : '';

    const metaParts = [timeStr, msgModel, msg.edited ? 'Edited' : ''].filter(Boolean);
    const metaSuffix = metaParts.length > 0 ? ` _(${metaParts.join(' · ')})_` : '';

    lines.push(`## ${author}${metaSuffix}`);
    lines.push('');

    if (msg.attachments && msg.attachments.length > 0) {
      const attList = msg.attachments
        .map((att) => `\`${att.name}\` (${formatFileSize(att.size)})`)
        .join(', ');
      lines.push(`**Attachments:** ${attList}`);
      lines.push('');
    }

    lines.push(msg.content.trim() || '_No text content_');
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
