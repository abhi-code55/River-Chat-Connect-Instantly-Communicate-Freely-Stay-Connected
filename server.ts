import express from 'express';
import path from 'node:path';
import { createApiRouter } from './backend/routes/api.ts';
import { serverEnv } from './backend/config/env.ts';

async function startServer(): Promise<void> {
  const app = express();

  // Trust AI Studio / Cloud Run reverse proxy for accurate rate-limiting IP resolution
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers (no X-Frame-Options so AI Studio iframe preview works seamlessly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Mount API routes
  app.use('/api', createApiRouter());

  if (serverEnv.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(serverEnv.port, '0.0.0.0', () => {
    console.log(`River Chat server listening on http://0.0.0.0:${serverEnv.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start River Chat server:', err);
  process.exit(1);
});
