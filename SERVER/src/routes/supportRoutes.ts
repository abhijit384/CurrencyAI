import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authRateLimit } from '../middleware/authRateLimit.js';
import { emailService } from '../services/emailService.js';
import { answerCustomerCare } from '../services/supportAssistantService.js';

export const supportRoutes = Router();
supportRoutes.post('/assistant/chat', authRateLimit(12, 10 * 60 * 1000), async (req, res, next) => {
  try {
    const input = z.strictObject({
      language: z.enum(['en', 'hi', 'bn']).optional().default('en'),
      messages: z.array(z.strictObject({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1200),
      })).min(1).max(10),
    }).parse(req.body);
    const answer = await answerCustomerCare(input.messages, input.language);
    if (!answer) return res.status(503).json({ code: 'AI_UNAVAILABLE' });
    return res.json(answer);
  } catch (error) {
    return next(error);
  }
});
supportRoutes.post('/tickets', authRateLimit(5, 30 * 60 * 1000), async (req, res, next) => {
  try {
    const ticket = z.strictObject({
      name: z.string().trim().min(2).max(80),
      email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
      category: z.enum(['account', 'scan', 'accessibility', 'privacy', 'technical', 'other']),
      message: z.string().trim().min(15).max(4000),
    }).parse(req.body);
    const caseId = `CAI-${randomUUID().toUpperCase()}`;
    const delivery = await emailService.sendSupportTicket({ ...ticket, caseId });
    return res.status(202).json({ caseId, received: true, customerConfirmationSent: delivery.customerConfirmationSent });
  } catch (error) {
    return next(error);
  }
});
