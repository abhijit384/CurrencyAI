import { historyRepository } from '../src/repositories/historyRepository.js';
import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app/createApp.js';
import { accessToken } from './fixtures/accessToken.js';
import * as denomination from '../src/services/denominationEvidenceService.js';
import * as security from '../src/services/visualSecurityService.js';
import { scanWebImage } from '../src/services/webScanService.js';
const front = { imageBase64: '/9j/' + 'A'.repeat(200), width: 1280, height: 600 };
const base = {
  denominationAssessment: {
    denomination: 500 as const,
    confidence: 'HIGH' as const,
    visibleNumeral: '500' as const,
    evidence: ['Visible 500 numeral', 'Five hundred rupees words'],
  },
};
afterEach(() => vi.restoreAllMocks());
describe('isolated web scan adapter', () => {
  it.each([
    ['NORMAL_BANKNOTE', 'VISUALLY_CONSISTENT', 'REAL'],
    ['NORMAL_BANKNOTE', 'SUSPICIOUS', 'FAKE'],
    ['SPECIMEN_OR_SAMPLE', 'UNABLE_TO_VERIFY', 'SPECIMEN'],
    ['UNKNOWN', 'VISUALLY_CONSISTENT', 'UNABLE_TO_VERIFY'],
  ] as const)(
    'maps %s / %s to %s with combined evidence only',
    async (documentType, assessment, status) => {
      const provider = vi
        .spyOn(denomination, 'analyzeDenominationEvidence')
        .mockResolvedValue({
          ...base,
          securityAssessment: {
            documentType,
            assessment,
            confidence: 'HIGH',
            observations: ['Visible design evidence'],
            suspiciousObservations: [],
            limitations: [],
          },
        });
      const extra = vi.spyOn(security, 'analyzeVisualSecurity');
      const result = await scanWebImage(front, 'web-test', new AbortController().signal);
      expect(result.status).toBe(status);
      expect(result.denomination).toBe(500);
      expect(extra).not.toHaveBeenCalled();
      expect(provider.mock.calls[0]?.[0].predictions).toEqual([]);
      expect(provider.mock.calls[0]?.[0].ocr).toBeNull();
    },
  );
  it('unsupported 2000 stays invalid with no security call', async () => {
    vi.spyOn(denomination, 'analyzeDenominationEvidence').mockResolvedValue({
      denominationAssessment: {
        denomination: 2000,
        confidence: 'HIGH',
        visibleNumeral: '2000',
        evidence: ['Visible 2000 numeral', 'Two thousand rupees words'],
      },
    });
    const extra = vi.spyOn(security, 'analyzeVisualSecurity');
    const value = await scanWebImage(front, 'invalid', new AbortController().signal);
    expect(value.status).toBe('INVALID');
    expect(value.denomination).toBeNull();
    expect(extra).not.toHaveBeenCalled();
  });
  it('quota/failed denomination cannot trigger another expensive request', async () => {
    vi.spyOn(denomination, 'analyzeDenominationEvidence').mockResolvedValue(null);
    const extra = vi.spyOn(security, 'analyzeVisualSecurity');
    expect((await scanWebImage(front, 'failed', new AbortController().signal)).status).toBe(
      'UNABLE_TO_VERIFY',
    );
    expect(extra).not.toHaveBeenCalled();
  });
  it.each([
    ['GEMINI_TEMPORARILY_UNAVAILABLE', 'temporarily busy'],
    ['GEMINI_QUOTA_EXHAUSTED', 'quota is exhausted'],
    ['GEMINI_AUTH_ERROR', 'API credentials'],
  ])('reports %s without assessing the note or calling security', async (category, message) => {
    vi.spyOn(denomination, 'analyzeDenominationEvidence').mockImplementation(async (_input, onFailure) => {
      onFailure?.(category);
      return null;
    });
    const extra = vi.spyOn(security, 'analyzeVisualSecurity');
    const result = await scanWebImage(front, 'provider-failure', new AbortController().signal);
    expect(result.denomination).toBeNull();
    expect(result.status).toBe('UNABLE_TO_VERIFY');
    expect(result.message).toContain(message);
    expect(extra).not.toHaveBeenCalled();
  });
  it('security failure preserves resolved denomination', async () => {
    vi.spyOn(denomination, 'analyzeDenominationEvidence').mockResolvedValue(base);
    vi.spyOn(security, 'analyzeVisualSecurity').mockResolvedValue(null);
    const value = await scanWebImage(front, 'security-down', new AbortController().signal);
    expect(value.denomination).toBe(500);
    expect(value.status).toBe('UNABLE_TO_VERIFY');
  });
  it('cannot promote weak denomination evidence to REAL', async () => {
    vi.spyOn(denomination, 'analyzeDenominationEvidence').mockResolvedValue({
      ...base,
      denominationAssessment: { ...base.denominationAssessment, confidence: 'LOW' },
    });
    const extra = vi.spyOn(security, 'analyzeVisualSecurity');
    expect(
      (await scanWebImage(front, 'weak', new AbortController().signal)).denomination,
    ).toBeNull();
    expect(extra).not.toHaveBeenCalled();
  });
  it('aborted response never commits a result', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.spyOn(denomination, 'analyzeDenominationEvidence').mockResolvedValue(base);
    await expect(scanWebImage(front, 'old', controller.signal)).rejects.toThrow('CANCELLED');
  });
  it('older Android records with null analysis still return readable private history', async () => {
    const token = accessToken('legacy-web-fixture');
    await historyRepository.create('legacy-web-fixture', {
      denomination: '10',
      confidenceLevel: 'HIGH',
      status: 'SUCCESS',
      predictionMode: 'device',
    });
    const res = await request(createApp())
      .get('/web/history')
      .set('Authorization', 'Bearer ' + token);
    expect(res.status).toBe(200);
    expect(res.body.history[0].denomination).toBe('10');
    expect(res.body.history[0].status).toBe('UNABLE_TO_VERIFY');
    expect(res.body.history[0].reasons[0]).toContain('not saved');
  });
  it('web routes require the existing authenticated session', async () => {
    const response = await request(createApp()).post('/web/scan').send({ front, scanId: 'anon' });
    expect(response.status).toBe(401);
  });
  it('requires explicit saving, prevents duplicates, and returns private history', async () => {
    vi.spyOn(denomination, 'analyzeDenominationEvidence').mockResolvedValue({
      ...base,
      securityAssessment: {
        documentType: 'SPECIMEN_OR_SAMPLE',
        assessment: 'UNABLE_TO_VERIFY',
        observations: ['Visible SPECIMEN marking.'],
        suspiciousObservations: [],
        limitations: [],
      },
    });
    const app = createApp();
    const token = accessToken('web-history-fixture');
    const response = await request(app)
      .post('/web/scan')
      .set('Authorization', 'Bearer ' + token)
      .send({ front, scanId: 'saved-web' });
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('SPECIMEN');
    expect(response.body.historyId).toBeUndefined();
    const before = await request(app).get('/web/history').set('Authorization','Bearer '+token);
    expect(before.body.history).toHaveLength(0);
    const saved = await request(app).post('/web/history').set('Authorization','Bearer '+token).send({scanId:'saved-web'});
    expect(saved.status).toBe(201);
    const duplicate = await request(app).post('/web/history').set('Authorization','Bearer '+token).send({scanId:'saved-web'});
    expect(duplicate.body.id).toBe(saved.body.id);
    const history = await request(app)
      .get('/web/history')
      .set('Authorization', 'Bearer ' + token);
    expect(history.body.history[0].status).toBe('SPECIMEN');
    expect(history.body.history).toHaveLength(1);
    expect(history.body.history[0]).not.toHaveProperty('imageBase64');
    const other = await request(app)
      .get('/web/history')
      .set('Authorization', 'Bearer ' + accessToken('web-other-fixture'));
    expect(
      other.body.history.some((row: { id: string }) => row.id === saved.body.id),
    ).toBe(false);
  });
});
