import express from 'express';
import multer from 'multer';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.ts';
import { apiRateLimiter, chatRateLimiter, uploadRateLimiter } from '../middleware/rateLimit.ts';
import {
  formatGeminiError,
  generateChatTitle,
  streamChatResponse,
} from '../services/geminiService.ts';
import type {
  ChatTurnInput,
  IncomingAttachment,
  NexaModelOption,
  NexaResponseStyle,
} from '../services/geminiService.ts';
import {
  deleteUserConversation,
  listUserConversations,
  updateConversationTitleViaRest,
} from '../services/firestoreRestService.ts';

const ALLOWED_MODELS = new Set<NexaModelOption>([
  'gemini-4-hydrogen',
  'gemini-4-hydrogen-deep',
  'gemini-3.1-flash-lite',
]);

const ALLOWED_STYLES = new Set<NexaResponseStyle>([
  'balanced',
  'concise',
  'creative',
  'technical',
  'tutor',
  'analytical',
]);

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ALLOWED_PDF_MIMES = new Set(['application/pdf']);
const ALLOWED_TEXT_MIMES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/html',
  'text/css',
  'text/javascript',
  'application/json',
  'application/javascript',
  'application/xml',
  'text/xml',
]);
const ALLOWED_TEXT_EXTS = new Set([
  '.txt', '.md', '.markdown', '.csv', '.json', '.js', '.jsx', '.ts', '.tsx',
  '.py', '.java', '.go', '.rs', '.c', '.cpp', '.h', '.html', '.css', '.scss',
  '.sql', '.yaml', '.yml', '.xml', '.sh', '.env', '.toml',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB max per attachment
    files: 1,
  },
});

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.use(apiRateLimiter);

  // Public health check
  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'river-chat-api' });
  });

  // Verify Firebase ID token and return authenticated session claims
  router.get('/auth/verify', requireAuth, (req, res) => {
    const user = req.authUser!;
    res.json({
      authenticated: true,
      user: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.name,
        picture: user.picture,
      },
    });
  });

  // Upload and validate an attachment (image, PDF, or text/code file)
  router.post(
    '/attachments/upload',
    requireAuth,
    requireVerifiedEmail,
    uploadRateLimiter,
    upload.single('file'),
    (req, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file provided.' });
        return;
      }

      const originalName = (file.originalname || 'attachment').replace(/[^\w.\- ()]/g, '_').slice(0, 120);
      const extMatch = originalName.toLowerCase().match(/\.[a-z0-9]+$/);
      const ext = extMatch ? extMatch[0] : '';
      const mimeType = file.mimetype || 'application/octet-stream';

      if (ALLOWED_IMAGE_MIMES.has(mimeType)) {
        const inlineBase64 = file.buffer.toString('base64');
        res.json({
          attachment: {
            name: originalName,
            mimeType,
            size: file.size,
            kind: 'image',
            inlineBase64,
          } satisfies IncomingAttachment,
        });
        return;
      }

      if (ALLOWED_PDF_MIMES.has(mimeType) || ext === '.pdf') {
        const inlineBase64 = file.buffer.toString('base64');
        res.json({
          attachment: {
            name: originalName,
            mimeType: 'application/pdf',
            size: file.size,
            kind: 'pdf',
            inlineBase64,
          } satisfies IncomingAttachment,
        });
        return;
      }

      if (ALLOWED_TEXT_MIMES.has(mimeType) || ALLOWED_TEXT_EXTS.has(ext)) {
        const extractedText = file.buffer.toString('utf-8').slice(0, 40000);
        res.json({
          attachment: {
            name: originalName,
            mimeType: mimeType.startsWith('text/') ? mimeType : 'text/plain',
            size: file.size,
            kind: 'text',
            extractedText,
          } satisfies IncomingAttachment,
        });
        return;
      }

      res.status(400).json({
        error: 'Unsupported file type. Upload PNG, JPG, WebP, GIF, PDF, or plain-text/code files.',
      });
    }
  );

  // Streaming (SSE) or non-streaming AI chat generation
  router.post('/chat/stream', requireAuth, requireVerifiedEmail, chatRateLimiter, async (req, res) => {
    const body = req.body as {
      messages?: unknown;
      modelId?: unknown;
      responseStyle?: unknown;
      language?: unknown;
      customInstructions?: unknown;
      stream?: unknown;
    };

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'At least one message is required.' });
      return;
    }

    const sanitizedMessages: ChatTurnInput[] = [];
    for (const item of body.messages.slice(-40)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const role = rec.role === 'assistant' ? 'assistant' : rec.role === 'user' ? 'user' : null;
      if (!role) continue;
      const content = typeof rec.content === 'string' ? rec.content.slice(0, 100000) : '';
      const rawAtts = Array.isArray(rec.attachments) ? rec.attachments.slice(0, 5) : [];
      const attachments: IncomingAttachment[] = rawAtts
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        .map((a) => ({
          name: typeof a.name === 'string' ? a.name.slice(0, 120) : 'file',
          mimeType: typeof a.mimeType === 'string' ? a.mimeType.slice(0, 80) : 'application/octet-stream',
          size: typeof a.size === 'number' ? a.size : 0,
          kind: a.kind === 'image' ? 'image' : a.kind === 'pdf' ? 'pdf' : 'text',
          inlineBase64: typeof a.inlineBase64 === 'string' ? a.inlineBase64 : undefined,
          extractedText: typeof a.extractedText === 'string' ? a.extractedText.slice(0, 40000) : undefined,
        }));

      if (content.trim() || attachments.length > 0) {
        sanitizedMessages.push({ role, content, attachments });
      }
    }

    if (sanitizedMessages.length === 0) {
      res.status(400).json({ error: 'Message content cannot be empty.' });
      return;
    }

    const modelId: NexaModelOption =
      typeof body.modelId === 'string' && ALLOWED_MODELS.has(body.modelId as NexaModelOption)
        ? (body.modelId as NexaModelOption)
        : 'gemini-4-hydrogen';

    const responseStyle: NexaResponseStyle =
      typeof body.responseStyle === 'string' && ALLOWED_STYLES.has(body.responseStyle as NexaResponseStyle)
        ? (body.responseStyle as NexaResponseStyle)
        : 'balanced';

    const language = typeof body.language === 'string' ? body.language.slice(0, 40) : 'English';
    const customInstructions =
      typeof body.customInstructions === 'string' ? body.customInstructions.slice(0, 1500) : '';
    const shouldStream = body.stream !== false;

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    if (!shouldStream) {
      try {
        let fullText = '';
        for await (const chunk of streamChatResponse({
          messages: sanitizedMessages,
          modelId,
          responseStyle,
          language,
          customInstructions,
          signal: controller.signal,
        })) {
          fullText += chunk;
        }
        res.json({ text: fullText, modelId, responseStyle });
      } catch (err) {
        const mapped = formatGeminiError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
      return;
    }

    // Server-Sent Events streaming mode
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      for await (const chunk of streamChatResponse({
        messages: sanitizedMessages,
        modelId,
        responseStyle,
        language,
        customInstructions,
        signal: controller.signal,
      })) {
        if (controller.signal.aborted) break;
        res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunk })}\n\n`);
      }

      if (!controller.signal.aborted) {
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      }
      res.end();
    } catch (err) {
      if (!controller.signal.aborted) {
        const mapped = formatGeminiError(err);
        res.write(`data: ${JSON.stringify({ type: 'error', error: mapped.message })}\n\n`);
      }
      res.end();
    }
  });

  // Auto-generate a crisp title from the user's opening prompt
  router.post('/chat/title', requireAuth, requireVerifiedEmail, chatRateLimiter, async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
    if (!prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required to generate a title.' });
      return;
    }
    const title = await generateChatTitle(prompt);
    res.json({ title });
  });

  // REST conversation history endpoints backed by user-scoped Firestore REST API
  router.get('/conversations', requireAuth, async (req, res) => {
    try {
      const conversations = await listUserConversations(req.authUser!.uid, req.authUser!.token);
      res.json({ conversations });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to retrieve conversations.',
      });
    }
  });

  router.patch('/conversations/:id', requireAuth, requireVerifiedEmail, async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 120) {
      res.status(400).json({ error: 'Title must be between 1 and 120 characters.' });
      return;
    }
    try {
      await updateConversationTitleViaRest(req.params.id, title, req.authUser!.token);
      res.json({ ok: true, id: req.params.id, title });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to update conversation title.',
      });
    }
  });

  router.delete('/conversations/:id', requireAuth, requireVerifiedEmail, async (req, res) => {
    try {
      await deleteUserConversation(req.params.id, req.authUser!.token);
      res.json({ ok: true, id: req.params.id });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to delete conversation.',
      });
    }
  });

  // Multer & API error handler
  router.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File exceeds the 8 MB size limit.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return router;
}
