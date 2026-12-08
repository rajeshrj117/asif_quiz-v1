import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { assertConfig, config } from './config.js';
import { query } from './db.js';
import { authenticate } from './auth.js';
import { errorHandler, wrap } from './http.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import questionRoutes from './routes/questions.js';
import studentRoutes from './routes/students.js';
import examRoutes from './routes/exams.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../dist');

export function createApp() {
  assertConfig();
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:'],
        mediaSrc: ["'self'", 'https:', 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
  }));
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '200kb' }));

  // Health check (also verifies the database connection).
  app.get('/api/health', wrap(async (_req, res) => {
    await query('SELECT 1');
    res.json({ ok: true });
  }));

  // CSRF defence in depth (cookies are SameSite=Lax): reject cross-origin state-changing requests.
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    if (!origin) return next();
    try {
      const host = req.get('x-forwarded-host') || req.get('host');
      if (new URL(origin).host === host || config.allowedOrigins.includes(origin)) return next();
    } catch { /* fall through */ }
    res.status(403).json({ error: 'Cross-origin request blocked.' });
  });

  app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Please slow down.' } }));
  app.use('/api', wrap(authenticate));

  app.use('/api/auth', authRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api/questions', questionRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/exams', examRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  if (existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'index.html')); });
  }

  app.use(errorHandler);
  return app;
}

export default createApp();
