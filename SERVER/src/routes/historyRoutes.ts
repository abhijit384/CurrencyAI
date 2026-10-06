import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { historyRepository } from '../repositories/historyRepository.js';
const valid = ['10','20','50','100','200','500'] as const;
const createSchema = z.object({ denomination: z.enum(valid).nullable(), confidenceLevel: z.enum(['HIGH','MODERATE','LOW']).nullable(), status: z.string(), predictionMode: z.enum(['on-device','backend','mock']), mlResult: z.unknown().optional(), ocrResult: z.unknown().optional(), geminiResult: z.unknown().optional(), imageQuality: z.unknown().optional(), visualAssistance: z.string().nullable().optional(), modelVersion: z.string().nullable().optional() }).superRefine((v, ctx) => { if (v.status === 'INVALID_CURRENCY_NOTE' && v.denomination !== null) ctx.addIssue({ code: 'custom', message: 'Invalid currency must have null denomination.', path: ['denomination'] }); });
export const historyRoutes = Router(); historyRoutes.use(requireAuth);
historyRoutes.get('/', async (req, res) => res.json({ history: await historyRepository.list(req.userId!) }));
historyRoutes.post('/', async (req, res, next) => { try { const record = createSchema.parse(req.body); res.status(201).json({ id: await historyRepository.create(req.userId!, record) }); } catch (e) { next(e); } });
