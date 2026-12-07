export type ModelOptionId = 'gemini-4-hydrogen' | 'gemini-4-hydrogen-deep' | 'gemini-3.1-flash-lite';
export type ResponseStyleId = 'balanced' | 'concise' | 'creative' | 'technical' | 'tutor' | 'analytical';
export type ThemePreference = 'light' | 'dark' | 'system';

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]{1,128}$/,
  DISPLAY_NAME_MAX: 100,
  BIO_MAX: 300,
  PHOTO_URL_MAX: 65536,
  LANGUAGE_MAX: 40,
  CUSTOM_INSTRUCTIONS_MAX: 1500,
  CONVERSATION_TITLE_MAX: 120,
  MESSAGE_PREVIEW_MAX: 200,
  MESSAGE_CONTENT_MAX: 100000,
  MAX_ATTACHMENTS: 5,
  MAX_UPLOAD_BYTES: 8 * 1024 * 1024,
} as const;

export interface ModelMetadata {
  id: ModelOptionId;
  label: string;
  shortLabel: string;
  description: string;
  supportsVision: boolean;
}

export const NEXA_MODELS: ModelMetadata[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'River Standard',
    shortLabel: 'Standard',
    description: 'Balanced intelligence, speed, and multimodal file & image analysis.',
    supportsVision: true,
  },
  {
    id: 'gemini-4-hydrogen-deep',
    label: 'River Deep Reason',
    shortLabel: 'Deep Reason',
    description: 'Extended reasoning depth for complex architecture, math, and debugging.',
    supportsVision: true,
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'River Fast',
    shortLabel: 'Fast',
    description: 'Ultra-low latency model for rapid summaries, translations, and Q&A.',
    supportsVision: true,
  },
];

export interface ResponseStyleMetadata {
  id: ResponseStyleId;
  label: string;
  description: string;
}

export const RESPONSE_STYLES: ResponseStyleMetadata[] = [
  { id: 'balanced', label: 'Balanced', description: 'Clear, structured, everyday versatility' },
  { id: 'concise', label: 'Concise', description: 'Short, direct answers with zero filler' },
  { id: 'technical', label: 'Technical', description: 'Engineering rigor, code, and trade-offs' },
  { id: 'tutor', label: 'Tutor', description: 'Step-by-step explanations with examples' },
  { id: 'creative', label: 'Creative', description: 'Expressive storytelling and ideation' },
  { id: 'analytical', label: 'Analytical', description: 'Structured comparisons and pros/cons' },
];

export const SUPPORTED_LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Japanese',
  'Mandarin Chinese',
  'Portuguese',
  'Arabic',
  'Korean',
  'Italian',
] as const;

export interface ExamplePrompt {
  id: string;
  category: string;
  title: string;
  prompt: string;
  recommendedStyle: ResponseStyleId;
}

export const EXAMPLE_PROMPTS: ExamplePrompt[] = [
  {
    id: 'explain-quantum',
    category: 'Learn',
    title: 'Explain distributed consensus simply',
    prompt:
      'Explain how the Raft consensus algorithm achieves fault tolerance in distributed databases. Start with an intuitive analogy, then walk through leader election and log replication.',
    recommendedStyle: 'tutor',
  },
  {
    id: 'debug-code',
    category: 'Engineering',
    title: 'Write & optimize a rate limiter',
    prompt:
      'Write a clean TypeScript token-bucket rate limiter class with sliding refill logic, unit test cases, and explain how to avoid race conditions in a multi-instance Node.js service.',
    recommendedStyle: 'technical',
  },
  {
    id: 'draft-essay',
    category: 'Writing',
    title: 'Draft a product launch memo',
    prompt:
      'Draft a crisp internal product launch memo for an upcoming mobile offline-sync feature. Include the problem statement, user impact, rollout phases, and key success metrics.',
    recommendedStyle: 'balanced',
  },
  {
    id: 'translate-summarize',
    category: 'Analysis',
    title: 'Compare Postgres vs Firestore',
    prompt:
      'Compare PostgreSQL and Cloud Firestore for a real-time SaaS workspace app. Create a structured comparison table covering schema flexibility, querying, scaling, and cost trade-offs.',
    recommendedStyle: 'analytical',
  },
];

export const DEFAULT_USER_SETTINGS = {
  theme: 'system' as ThemePreference,
  language: 'English',
  responseStyle: 'balanced' as ResponseStyleId,
  modelId: 'gemini-4-hydrogen' as ModelOptionId,
  enterToSend: true,
  saveHistory: true,
  streamResponses: true,
  customInstructions: '',
};
