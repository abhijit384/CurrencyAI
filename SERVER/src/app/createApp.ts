import cors from 'cors';
import {webRoutes} from '../routes/webRoutes.js';
import express from 'express';
import { errorHandler } from '../middleware/errorHandler.js';
import { analysisRoutes } from '../routes/analysisRoutes.js';
import { authRoutes } from '../routes/authRoutes.js';
import { historyRoutes } from '../routes/historyRoutes.js';
import { supportRoutes } from '../routes/supportRoutes.js';
import { geminiService } from '../services/geminiService.js';
import { env } from '../config/env.js';
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.NODE_ENV === 'development')
    app.use((req, res, next) => {
      res.on('finish', () =>
        console.info(`[CurrencyAI API] ${req.method} ${req.path} ${res.statusCode}`),
      );
      next();
    });
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  const origins = new Set(env.CORS_ORIGINS.split(',').map(v => v.trim()).filter(Boolean));
  app.use(cors({
    credentials: false,
    origin(origin, callback) {
      if (!origin || origins.has(origin)) return callback(null, true);
      if (env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return callback(null, true);
      return callback(null, false);
    },
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Scan-Id'],
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  }));
  app.use(express.json({ limit: '12mb' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/diagnostics', (_req, res) =>
    res.json({
      api: 'ok',
      recognitionEndpoint: '/analysis/image',
      recognitionTransport: 'json_base64',
      model: 'not_configured',
      modelReason: 'REAL_TFLITE_MODEL_MISSING',
      ocr: 'not_configured',
      gemini: geminiService.configured ? 'configured' : 'not_configured',
    }),
  );
  app.use('/auth', authRoutes);
  app.use('/history', historyRoutes);
  app.use('/support', supportRoutes);
  app.use('/web', webRoutes);
  app.use('/analysis', analysisRoutes);
  app.use(errorHandler);
  return app;
}
