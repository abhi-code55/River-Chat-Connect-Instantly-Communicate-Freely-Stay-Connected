import { auth } from '../config/firebase';
import type { ModelOptionId, ResponseStyleId } from '../config/constants';
import type { PendingAttachment } from '../types/chat';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function apiUrl(endpoint: string): string {
  return `${API_BASE_URL}${endpoint}`;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function verifyServerSession(): Promise<{
  authenticated: boolean;
  user: { uid: string; email: string; emailVerified: boolean; name: string; picture: string };
}> {
  const headers = await getAuthHeader();
  const res = await fetch(apiUrl('/api/auth/verify'), { headers });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to verify session.');
  }
  return res.json();
}

export async function uploadAttachmentFile(file: File): Promise<{
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text';
  inlineBase64?: string;
  extractedText?: string;
}> {
  const headers = await getAuthHeader();
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(apiUrl('/api/attachments/upload'), {
    method: 'POST',
    headers,
    body: formData,
  });

  const data = (await res.json().catch(() => ({}))) as {
    attachment?: {
      name: string;
      mimeType: string;
      size: number;
      kind: 'image' | 'pdf' | 'text';
      inlineBase64?: string;
      extractedText?: string;
    };
    error?: string;
  };

  if (!res.ok || !data.attachment) {
    throw new Error(data.error || 'Attachment upload failed.');
  }

  return data.attachment;
}

export interface StreamCompletionRequest {
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    attachments?: Array<{
      name: string;
      mimeType: string;
      size: number;
      kind: 'image' | 'pdf' | 'text';
      inlineBase64?: string;
      extractedText?: string;
    }>;
  }>;
  modelId: ModelOptionId;
  responseStyle: ResponseStyleId;
  language: string;
  customInstructions?: string;
  stream: boolean;
  signal: AbortSignal;
  onChunk: (accumulatedText: string, delta: string) => void;
}

export async function streamChatCompletion(req: StreamCompletionRequest): Promise<string> {
  const headers = await getAuthHeader();
  const response = await fetch(apiUrl('/api/chat/stream'), {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: req.messages,
      modelId: req.modelId,
      responseStyle: req.responseStyle,
      language: req.language,
      customInstructions: req.customInstructions,
      stream: req.stream,
    }),
    signal: req.signal,
  });

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!API_BASE_URL && (response.status === 404 || response.status === 405)) {
      throw new Error(
        'Backend API endpoint not found on this static host. Configure VITE_API_BASE_URL with your Express server URL to enable AI streaming.'
      );
    }
    throw new Error(errPayload.error || `AI request failed (${response.status}).`);
  }

  if (!req.stream) {
    const data = (await response.json()) as { text?: string; error?: string };
    if (data.error) throw new Error(data.error);
    const finalText = data.text || '';
    req.onChunk(finalText, finalText);
    return finalText;
  }

  if (!response.body) {
    throw new Error('Streaming response body unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const rawEvent of events) {
        const line = rawEvent
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;
        const jsonStr = line.slice('data:'.length).trim();
        if (!jsonStr) continue;

        let parsed: { type?: string; text?: string; error?: string };
        try {
          parsed = JSON.parse(jsonStr) as { type?: string; text?: string; error?: string };
        } catch {
          continue;
        }

        if (parsed.type === 'chunk' && typeof parsed.text === 'string') {
          accumulated += parsed.text;
          req.onChunk(accumulated, parsed.text);
        } else if (parsed.type === 'error') {
          throw new Error(parsed.error || 'An error occurred while generating the response.');
        } else if (parsed.type === 'done') {
          return accumulated;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return accumulated;
}

export async function generateAutoTitle(prompt: string): Promise<string> {
  const headers = await getAuthHeader();
  const res = await fetch(apiUrl('/api/chat/title'), {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt }),
  });

  if (!res.ok) {
    return prompt.trim().slice(0, 48) || 'New conversation';
  }
  const data = (await res.json()) as { title?: string };
  return data.title || prompt.trim().slice(0, 48) || 'New conversation';
}

export function stripAttachmentPayloadsForPrompt(
  attachments: PendingAttachment[]
): Array<{
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text';
  inlineBase64?: string;
  extractedText?: string;
}> {
  return attachments.map((att) => ({
    name: att.name,
    mimeType: att.mimeType,
    size: att.size,
    kind: att.kind,
    inlineBase64: att.inlineBase64,
    extractedText: att.extractedText,
  }));
}
