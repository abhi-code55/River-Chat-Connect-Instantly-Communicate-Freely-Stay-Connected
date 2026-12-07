import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { Content, Part } from '@google/genai';
import { serverEnv } from '../config/env.ts';

export type NexaModelOption = 'gemini-4-hydrogen' | 'gemini-4-hydrogen-deep' | 'gemini-3.1-flash-lite';
export type NexaResponseStyle = 'balanced' | 'concise' | 'creative' | 'technical' | 'tutor' | 'analytical';

export interface IncomingAttachment {
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text';
  inlineBase64?: string;
  extractedText?: string;
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
  attachments?: IncomingAttachment[];
}

export interface StreamChatParams {
  messages: ChatTurnInput[];
  modelId: NexaModelOption;
  responseStyle: NexaResponseStyle;
  language: string;
  customInstructions?: string;
  signal?: AbortSignal;
}

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || serverEnv.geminiApiKey;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const STYLE_DIRECTIVES: Record<NexaResponseStyle, string> = {
  balanced:
    'Provide clear, well-structured, directly helpful answers using clean Markdown formatting when appropriate.',
  concise:
    'Be remarkably concise and direct. Lead with the answer, skip filler, and use tight bullet points or compact code blocks.',
  creative:
    'Write with vivid imagination, expressive narrative flow, rich vocabulary, and original ideas while staying coherent.',
  technical:
    'Adopt the rigor of a principal software and systems engineer. Give precise technical explanations, production-ready code with language-tagged fenced blocks, edge cases, and complexity or security trade-offs.',
  tutor:
    'Explain concepts step by step like a patient, expert teacher. Use intuitive analogies, build from fundamentals, and check understanding with brief takeaways.',
  analytical:
    'Break problems down systematically. Compare options with pros/cons, highlight assumptions, use structured tables when comparing items, and finish with a clear recommendation.',
};

function buildSystemInstruction(
  responseStyle: NexaResponseStyle,
  language: string,
  customInstructions?: string
): string {
  const safeStyle = STYLE_DIRECTIVES[responseStyle] || STYLE_DIRECTIVES.balanced;
  const safeLanguage = (language || 'English').trim().slice(0, 40);
  const parts = [
    'You are River Chat, a highly capable, accurate, and thoughtful AI assistant.',
    `Response style: ${safeStyle}`,
    `Respond primarily in ${safeLanguage} unless the user explicitly asks to translate into or write in another language.`,
    'Format responses cleanly with Markdown. Always specify the programming language on fenced code blocks (e.g., ```typescript, ```python, ```bash).',
    'When analyzing uploaded images, PDFs, or text/code files, reference concrete details from the attachment accurately.',
  ];

  const trimmedCustom = (customInstructions || '').trim().slice(0, 1500);
  if (trimmedCustom) {
    parts.push(`User custom preferences:\n${trimmedCustom}`);
  }

  return parts.join('\n\n');
}

function resolveModelAndConfig(modelId: NexaModelOption): {
  model: string;
  thinkingConfig?: { thinkingLevel: ThinkingLevel };
} {
  switch (modelId) {
    case 'gemini-4-hydrogen-deep':
      return {
        model: 'gemini-4-hydrogen',
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      };
    case 'gemini-3.1-flash-lite':
      return {
        model: 'gemini-3.1-flash-lite',
      };
    case 'gemini-4-hydrogen':
    default:
      return {
        model: 'gemini-4-hydrogen',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      };
  }
}

function buildPartsFromTurn(turn: ChatTurnInput): Part[] {
  const parts: Part[] = [];
  const attachments = Array.isArray(turn.attachments) ? turn.attachments.slice(0, 5) : [];

  for (const att of attachments) {
    if ((att.kind === 'image' || att.kind === 'pdf') && att.inlineBase64) {
      parts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.inlineBase64,
        },
      });
    } else if (att.kind === 'text' && att.extractedText) {
      parts.push({
        text: `[Attached file: ${att.name}]\n\`\`\`\n${att.extractedText.slice(0, 40000)}\n\`\`\``,
      });
    }
  }

  const trimmedText = (turn.content || '').trim();
  if (trimmedText) {
    parts.push({ text: trimmedText });
  } else if (parts.length > 0) {
    parts.push({ text: 'Please analyze the attached file(s).' });
  }

  return parts;
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'AI service key is not configured. Please check your Settings > Secrets panel.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'The configured Gemini API key was rejected. Please verify your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      message: 'The selected Gemini model is currently unavailable. Please try River Standard or River Fast.',
    };
  }
  return {
    status: 500,
    message: 'Unable to generate a response right now. Please try again.',
  };
}

export async function* streamChatResponse(params: StreamChatParams): AsyncGenerator<string> {
  const ai = getGeminiClient();
  const { model, thinkingConfig } = resolveModelAndConfig(params.modelId);
  const systemInstruction = buildSystemInstruction(
    params.responseStyle,
    params.language,
    params.customInstructions
  );

  // Trim very long conversations to the latest 40 turns to preserve context safely
  const recentTurns = params.messages.slice(-40);
  const contents: Content[] = recentTurns
    .map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: buildPartsFromTurn(turn),
    }))
    .filter((entry) => entry.parts.length > 0);

  if (contents.length === 0) {
    throw new Error('Cannot send an empty conversation to Gemini.');
  }

  const responseStream = await ai.models.generateContentStream({
    model,
    contents,
    config: {
      systemInstruction,
      ...(thinkingConfig ? { thinkingConfig } : {}),
    },
  });

  for await (const chunk of responseStream) {
    if (params.signal?.aborted) {
      break;
    }
    const textChunk = chunk.text;
    if (textChunk) {
      yield textChunk;
    }
  }
}

export async function generateChatTitle(firstPrompt: string): Promise<string> {
  const cleaned = firstPrompt.trim().slice(0, 600);
  if (!cleaned) {
    return 'New conversation';
  }

  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Generate a crisp, natural 3 to 6 word title summarizing this user message. Return ONLY the plain title text without quotes, markdown, or trailing punctuation.\n\nMessage: ${cleaned}`,
    });

    const rawTitle = (response.text || '')
      .replace(/^["'`#\s]+|["'`.\s]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);

    return rawTitle || cleaned.slice(0, 48);
  } catch {
    return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}...` : cleaned;
  }
}
