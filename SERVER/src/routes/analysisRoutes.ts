import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { geminiService } from '../services/geminiService.js';
const input = z.object({ imageBase64: z.string().min(100).max(12_000_000) });
export const analysisRoutes = Router(); analysisRoutes.use(requireAuth);
analysisRoutes.post('/image', async (req, res, next) => { try { const { imageBase64 } = input.parse(req.body); const gemini = await geminiService.analyze(imageBase64).catch(() => null); if (gemini?.unsupported2000Evidence && gemini.confidence >= 0.8) return res.json({ status: 'INVALID_CURRENCY_NOTE', finalDenomination: null, confidenceLevel: null, reasonCodes: ['GEMINI_UNSUPPORTED_2000'], needsRetake: false, predictionMode: 'backend', isDemo: false }); return res.status(503).json({ code: 'PRIMARY_MODEL_UNAVAILABLE', message: 'A trained primary currency model is required. Gemini is never used as the sole classifier.', geminiAvailable: gemini !== null }); } catch (e) { next(e); } });
analysisRoutes.post('/quality', (_req, res) => res.status(501).json({ code: 'CV_SERVICE_NOT_CONNECTED', message: 'Run the Python CV service or use the integrated image endpoint.' }));
analysisRoutes.post('/ocr', (_req, res) => res.status(501).json({ code: 'OCR_NOT_CONFIGURED', message: 'On-device OCR is compatibility-gated for this Expo SDK.' }));
