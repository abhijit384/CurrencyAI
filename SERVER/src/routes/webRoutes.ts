import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { imageSchema } from '../validators/security.js';
import { scanWebImage } from '../services/webScanService.js';
import { runGeminiUsageScope, completeGeminiUsage } from '../services/geminiUsage.js';
import { securityRequestGate } from '../services/securityRequestGate.js';
import { rememberWebResult, saveWebResult } from '../services/webResultStore.js';
import { database } from '../config/database.js';
import { historyRepository } from '../repositories/historyRepository.js';
export const webRoutes = Router();
webRoutes.use(requireAuth);
webRoutes.delete('/history', async (req, res) => res.json({ deletedCount: await historyRepository.deleteAll(req.userId!) }));
webRoutes.delete('/history/:id', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success || !(await historyRepository.delete(req.userId!, id.success ? id.data : '')))
    return res.status(404).json({ code: 'HISTORY_NOT_FOUND' });
  return res.json({ deleted: true });
});
webRoutes.post('/history', async (req, res, next) => {
  try {
    const { scanId } = z.strictObject({ scanId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/) }).parse(req.body);
    return res.status(201).json({ id: await saveWebResult(req.userId!, scanId) });
  } catch (error) {
    if (error instanceof Error && ['RESULT_EXPIRED','RESULT_NOT_ELIGIBLE'].includes(error.message))
      return res.status(409).json({ code: error.message, message: error.message === 'RESULT_EXPIRED' ? 'This result expired. Please scan again before saving.' : 'Unverified results cannot be saved as verified scans.' });
    next(error);
  }
});
webRoutes.get('/history', async (req, res) => {
  const items = await database.all(
      'SELECT id, created_at as "createdAt", denomination, status, gemini_result as result, prediction_mode as "predictionMode" FROM history WHERE user_id=? ORDER BY created_at DESC LIMIT 100', req.userId!);
  const count = await database.get('SELECT COUNT(*) as total FROM history WHERE user_id=?', req.userId!) as { total: number };
  res.json({
    total: count.total,
    history: items.map((row) => {
      const item = row as {
        id: string;
        createdAt: string;
        denomination: string | null;
        status: string;
        result: string;
        predictionMode: string;
      };
      let result: { status?: unknown; reasons?: unknown } = {};
      try {
        const saved: unknown = JSON.parse(item.result);
        if (saved && typeof saved === 'object' && !Array.isArray(saved))
          result = saved as typeof result;
      } catch {
        /* Legacy history may have no saved security evidence. */
      }
      return {
        id: item.id,
        createdAt: item.createdAt,
        denomination: item.denomination,
        status:
          item.status === 'INVALID_CURRENCY_NOTE'
            ? 'INVALID'
            : ['REAL', 'FAKE', 'SPECIMEN', 'UNABLE_TO_VERIFY', 'INVALID'].includes(
                  String(result.status),
                )
              ? result.status
              : 'UNABLE_TO_VERIFY',
        reasons: Array.isArray(result.reasons)
          ? result.reasons.filter((r): r is string => typeof r === 'string')
          : ['Visual assessment details were not saved for this scan.'],
        source: item.predictionMode,
      };
    }),
  });
});
webRoutes.post('/scan', async (req, res, next) => {
  let lease: string | null = null;
  const controller = new AbortController();
  res.once('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  try {
    const { front, scanId } = z
      .strictObject({ front: imageSchema, scanId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/) })
      .parse(req.body);
    const gate = securityRequestGate.acquire(req.userId!);
    lease = gate.lease;
    if (!lease)
      return res
        .status(429)
        .json({ code: gate.code, message: 'Please wait before scanning again.' });
    const result = await runGeminiUsageScope(req.userId!, scanId, () =>
      scanWebImage(front, scanId, controller.signal),
    );
    if (controller.signal.aborted || res.destroyed) return;
    rememberWebResult(req.userId!, result);
    return res.json(result);
  } catch (error) {
    if (!controller.signal.aborted) next(error);
  } finally {
    if (lease) securityRequestGate.release(req.userId!, lease);
    completeGeminiUsage(
      req.userId!,
      typeof req.body?.scanId === 'string' ? req.body.scanId : randomUUID(),
    );
  }
});
