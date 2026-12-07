import type { ModelOptionId, ResponseStyleId, ThemePreference } from '../config/constants';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  bio: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface UserSettings {
  userId: string;
  theme: ThemePreference;
  language: string;
  responseStyle: ResponseStyleId;
  modelId: ModelOptionId;
  enterToSend: boolean;
  saveHistory: boolean;
  streamResponses: boolean;
  customInstructions: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AttachmentMeta {
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text';
  previewDataUrl?: string;
}

export interface PendingAttachment extends AttachmentMeta {
  id: string;
  inlineBase64?: string;
  extractedText?: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  modelId: ModelOptionId;
  responseStyle: ResponseStyleId;
  messageCount: number;
  lastMessagePreview: string;
  isPinned: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  responseStyle: string;
  attachments: AttachmentMeta[];
  sequence: number;
  edited: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
  isStreaming?: boolean;
  error?: string;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
