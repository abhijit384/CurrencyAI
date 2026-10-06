import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { imageSchema } from '../validators/security.js';
import { scanWebImage } from '../services/webScanService.js';
import { runGeminiUsageScope, completeGeminiUsage } from '../services/geminiUsage.js';
import { securityRequestGate } from '../services/securityRequestGate.js';
import { historyRepository } from '../repositories/historyRepository.js';
import { database } from '../config/database.js';
export const webRoutes = Router();
webRoutes.use(requireAuth);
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
    const id = await historyRepository.create(req.userId!, {
      denomination: result.denomination ? String(result.denomination) : null,
      confidenceLevel: result.denomination ? 'HIGH' : null,
      status:
        result.status === 'INVALID'
          ? 'INVALID_CURRENCY_NOTE'
          : result.denomination
            ? 'SUCCESS_BY_MULTI_EVIDENCE'
            : 'LOW_CONFIDENCE',
      predictionMode: 'backend',
      geminiResult: result,
      visualAssistance: result.message,
    });
    return res.json({ ...result, historyId: id });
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
