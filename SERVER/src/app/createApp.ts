import cors from 'cors'; import express from 'express';
import { errorHandler } from '../middleware/errorHandler.js';
import { analysisRoutes } from '../routes/analysisRoutes.js'; import { authRoutes } from '../routes/authRoutes.js'; import { historyRoutes } from '../routes/historyRoutes.js';
import { geminiService } from '../services/geminiService.js';
export function createApp() { const app = express(); app.disable('x-powered-by'); app.use(cors()); app.use(express.json({ limit: '12mb' })); app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'CurrencyAI API' })); app.get('/diagnostics', (_req, res) => res.json({ api: 'ok', model: 'awaiting_dataset', ocr: 'compatibility_gated', gemini: geminiService.configured ? 'configured' : 'not_configured' })); app.use('/auth', authRoutes); app.use('/history', historyRoutes); app.use('/analysis', analysisRoutes); app.use(errorHandler); return app; }
