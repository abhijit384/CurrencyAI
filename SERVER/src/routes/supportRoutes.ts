import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authRateLimit } from '../middleware/authRateLimit.js';
import { emailService } from '../services/emailService.js';

export const supportRoutes = Router();
supportRoutes.post('/tickets', authRateLimit(5, 30 * 60 * 1000), async (req, res, next) => {
  try {
    const ticket = z.strictObject({
      name: z.string().trim().min(2).max(80),
      email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
      category: z.enum(['account', 'scan', 'accessibility', 'privacy', 'technical', 'other']),
      message: z.string().trim().min(15).max(4000),
    }).parse(req.body);
    const caseId = `CAI-${randomUUID().toUpperCase()}`;
    await emailService.sendSupportTicket({ ...ticket, caseId });
    return res.status(202).json({ caseId, received: true });
  } catch (error) {
    return next(error);
  }
});
