import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { accessToken } from './fixtures/accessToken.js';
import { createApp } from '../src/app/createApp.js';
import { env } from '../src/config/env.js';
import { SecurityRequestGate } from '../src/services/securityRequestGate.js';

const original = { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL };
const classes = ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'];
const quality = {
  acceptable: true,
  blurScore: null,
  brightness: 'good',
  contrast: 'good',
  glareDetected: false,
  noteCoverage: null,
  perspectiveAcceptable: null,
  multipleNotesLikely: false,
  reasonCodes: [],
};
const front = { imageBase64: '/9j/' + 'A'.repeat(200), width: 1500, height: 700 };
const scores = [0.3257, 0.3739, 0.2555, 0.0335, 0.0032, 0.0018, 0.0061, 0.0001];
const recovery = {
  front,
  quality,
  ocr: null,
  predictions: classes.map((className, index) => ({ className, score: scores[index] })),
};
const security = (denomination = '20') => ({
  front,
  quality,
  ocr: null,
  denomination,
  confidence: 0.95,
});
const denominationResult = {
  denominationAssessment: {
    denomination: 20,
    confidence: 'HIGH',
    visibleNumeral: '20',
    evidence: ['Large 20 numeral visible', 'Twenty rupees words visible'],
  },
};
const securityResult = (denomination = 20) => ({
  denomination,
  imageQuality: 'GOOD',
  documentType: 'NORMAL_BANKNOTE',
  securityAssessment: 'VISUALLY_CONSISTENT',
  observations: [
    { feature: 'layout', status: 'PRESENT', reason: 'Visible layout is consistent' },
    { feature: 'numerals', status: 'PRESENT', reason: 'Numerals have expected placement' },
  ],
  denominationEvidence: [],
  suspiciousEvidence: [],
  warnings: [],
});
function token(user: string) {
  return accessToken(user);
}
function generated(value: unknown) {
  return new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }],
    }),
  );
}
function probe() {
  return new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] }));
}
beforeEach(() => {
  env.GEMINI_API_KEY = 'test-key';
  env.GEMINI_MODEL = 'gemini-test';
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_MODEL = original.model;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('real authenticated routes, validation, Gemini transport and request leases', () => {
  it('cancels disconnected A upstream work, releases its lease and leaves B independent', async () => {
    const app = createApp();
    const auth = `Bearer ${token('disconnect-user')}`;
    const started = Promise.withResolvers<void>();
    const aborted = Promise.withResolvers<void>();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        if (init.method !== 'POST') return probe();
        const context = JSON.parse(JSON.parse(init.body as string).contents[0].parts[0].text);
        if (context.denomination === '20') {
          started.resolve();
          return new Promise<Response>((_, reject) => {
            init.signal!.addEventListener(
              'abort',
              () => {
                aborted.resolve();
                reject(new DOMException('Cancelled', 'AbortError'));
              },
              { once: true },
            );
          });
        }
        expect(init.signal!.aborted).toBe(false);
        return generated(securityResult(Number(context.denomination)));
      }),
    );
    const a = request(app)
      .post('/analysis/security')
      .set('Authorization', auth)
      .set('X-Scan-Id', 'disconnect-A')
      .send(security());
    const resultA = a.then(() => 'unexpected success').catch(() => 'cancelled');
    await started.promise;
    a.abort();
    await aborted.promise;
    expect(await resultA).toBe('cancelled');
    const resultB = await request(app)
      .post('/analysis/security')
      .set('Authorization', auth)
      .set('X-Scan-Id', 'disconnect-B')
      .send(security('500'));
    expect(resultB.status).toBe(200);
    expect(resultB.body.evidence.denomination).toBe(500);
  });
  it('serves ten consecutive denomination/security pairs with fresh bodies and request IDs', async () => {
    const app = createApp();
    const auth = `Bearer ${token('ten-scan-user')}`;
    const bodies: Record<string, unknown>[] = [];
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method !== 'POST') return probe();
      const body = JSON.parse(init.body as string);
      bodies.push(body);
      const context = JSON.parse(body.contents[0].parts[0].text);
      return generated(
        context.task ? denominationResult : securityResult(Number(context.denomination)),
      );
    });
    vi.stubGlobal('fetch', fetcher);
    const requestIds = new Set<string>();
    for (let index = 0; index < 10; index++) {
      const scanId = `sequential-${index}`;
      const denomination = await request(app)
        .post('/analysis/denomination')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId)
        .send(recovery);
      expect(denomination.status).toBe(200);
      requestIds.add(denomination.headers['x-request-id']!);
      const visual = await request(app)
        .post('/analysis/security')
        .set('Authorization', auth)
        .set('X-Scan-Id', scanId)
        .send(security());
      expect(visual.status).toBe(200);
      expect(visual.body.evidence.securityAssessment).toBe('VISUALLY_CONSISTENT');
      requestIds.add(visual.headers['x-request-id']!);
    }
    expect(bodies).toHaveLength(20);
    expect(requestIds.size).toBe(20);
    expect(console.info).toHaveBeenCalledWith(
      '[CurrencyAI Server][scan=sequential-9] /security finish',
      expect.objectContaining({ scanId: 'sequential-9', httpStatus: 200 }),
    );
  });
  it('serves B while A is delayed; A cleanup cannot release B request lease', async () => {
    const gate = new SecurityRequestGate();
    const a = gate.acquire('user');
    const b = gate.acquire('user');
    gate.release('user', a.lease!);
    gate.release('user', a.lease!);
    const c = gate.acquire('user');
    const d = gate.acquire('user');
    const e = gate.acquire('user');
    expect([b, c, d, e].every((entry) => entry.lease !== null)).toBe(true);
    expect(gate.acquire('user').code).toBe('EVIDENCE_BUSY');
    const app = createApp();
    const auth = `Bearer ${token('overlap-user')}`;
    let finishA!: () => void;
    const started = Promise.withResolvers<void>();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        if (init.method !== 'POST') return probe();
        const context = JSON.parse(JSON.parse(init.body as string).contents[0].parts[0].text);
        if (context.denomination === '20') {
          started.resolve();
          await new Promise<void>((resolve) => {
            finishA = resolve;
          });
        }
        return generated(securityResult(Number(context.denomination)));
      }),
    );
    const pendingA = request(app)
      .post('/analysis/security')
      .set('Authorization', auth)
      .set('X-Scan-Id', 'delayed-A')
      .send(security())
      .then((res) => res);
    await started.promise;
    const bResponse = await request(app)
      .post('/analysis/security')
      .set('Authorization', auth)
      .set('X-Scan-Id', 'new-B')
      .send(security('500'));
    expect(bResponse.status).toBe(200);
    expect(bResponse.body.evidence.denomination).toBe(500);
    finishA();
    expect((await pendingA).body.evidence.denomination).toBe(20);
  });
  it.each([429, 502, 503])(
    'preserves Gemini transient HTTP %i as a technical reason code',
    async (status) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async () => new Response('{}', { status })),
      );
      const res = await request(createApp())
        .post('/analysis/security')
        .set('Authorization', `Bearer ${token('transient-' + status)}`)
        .set('X-Scan-Id', `transient-${status}`)
        .send(security());
      expect(res.status).toBe(503);
      expect(res.body.code).toBe(
        status === 429 ? 'GEMINI_RATE_LIMITED' : 'GEMINI_TEMPORARILY_UNAVAILABLE',
      );
      expect(res.body.secondaryRetryHandled).toBe(true);
    },
  );
  it('does not classify a valid inconclusive result as unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          generated({ ...securityResult(), securityAssessment: 'UNABLE_TO_VERIFY' }),
        ),
    );
    const res = await request(createApp())
      .post('/analysis/security')
      .set('Authorization', `Bearer ${token('inconclusive-user')}`)
      .send(security());
    expect(res.status).toBe(200);
    expect(res.body.evidence.assessment).toBe('UNABLE_TO_VERIFY');
  });
  it('never calls Gemini for unsupported or malformed input', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const res = await request(createApp())
      .post('/analysis/security')
      .set('Authorization', `Bearer ${token('invalid-user')}`)
      .send(security('2000'));
    expect(res.status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
