import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app/createApp.js';
import { emailService } from '../src/services/emailService.js';

const app = createApp();

describe('CurrencyAI customer-care tickets', () => {
  afterEach(() => vi.restoreAllMocks());

  it('assigns a unique case ID and sends a valid ticket to customer care', async () => {
    const send = vi.spyOn(emailService, 'sendSupportTicket').mockResolvedValue();
    const first = await request(app).post('/support/tickets').send({
      name: 'Test Customer',
      email: 'customer@example.com',
      category: 'scan',
      message: 'The scan result is unclear and I need help with the next step.',
    });
    const second = await request(app).post('/support/tickets').send({
      name: 'Test Customer',
      email: 'customer@example.com',
      category: 'scan',
      message: 'The scan result is unclear and I need help with the next step.',
    });

    expect(first.status).toBe(202);
    expect(first.body).toMatchObject({ received: true });
    expect(first.body.caseId).toMatch(/^CAI-[0-9A-F-]{36}$/);
    expect(second.body.caseId).not.toBe(first.body.caseId);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      caseId: first.body.caseId,
      email: 'customer@example.com',
      category: 'scan',
    }));
  });

  it('rejects malformed tickets before email delivery', async () => {
    const send = vi.spyOn(emailService, 'sendSupportTicket').mockResolvedValue();
    const response = await request(app).post('/support/tickets').send({
      name: 'A',
      email: 'not-an-email',
      category: 'unknown',
      message: 'short',
    });
    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
});
