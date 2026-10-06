import { describe, expect, it, vi, afterEach } from 'vitest';
import { parseSecurityOutput, securityInputSchema } from '../src/validators/security.js';
import { analyzeVisualSecurity } from '../src/services/visualSecurityService.js';
import { env } from '../src/config/env.js';
import { SecurityRequestGate } from '../src/services/securityRequestGate.js';
const output = {
  denomination: 100,
  imageQuality: 'GOOD',
  documentType: 'NORMAL_BANKNOTE',
  securityAssessment: 'VISUALLY_CONSISTENT',
  observations: [{ feature: 'layout', status: 'PRESENT', reason: 'Visible region' }],
  denominationEvidence: [],
  suspiciousEvidence: [],
  warnings: [],
};
const input = {
  front: { imageBase64: '/9j/' + 'A'.repeat(200), width: 1000, height: 500 },
  denomination: '100',
  confidence: 0.95,
  ocr: null,
  quality: {
    acceptable: true,
    blurScore: null,
    brightness: 'good',
    contrast: 'good',
    glareDetected: false,
    noteCoverage: null,
    perspectiveAcceptable: null,
    multipleNotesLikely: false,
    reasonCodes: [],
  },
};
const original = { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL };
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_MODEL = original.model;
  vi.unstubAllGlobals();
});
describe('strict security boundary', () => {
  it('bounds paid requests with owned leases and resets the per-user budget', () => {
    let now = 0;
    const gate = new SecurityRequestGate(() => now, 40, 1);
    const first = gate.acquire('user');
    expect(first.lease).toBeTypeOf('string');
    expect(gate.acquire('user').code).toBe('EVIDENCE_BUSY');
    gate.release('user', first.lease!);
    for (let i = 0; i < 39; i++) {
      const acquired = gate.acquire('user');
      expect(acquired.lease).toBeTypeOf('string');
      gate.release('user', acquired.lease!);
    }
    expect(gate.acquire('user').code).toBe('EVIDENCE_RATE_LIMITED');
    now = 60001;
    expect(gate.acquire('user').lease).toBeTypeOf('string');
  });
  it('validates output and rejects extra keys/malformed enums', () => {
    expect(parseSecurityOutput(output).denomination).toBe(100);
    expect(() => parseSecurityOutput({ ...output, real: true })).toThrow();
    expect(() => parseSecurityOutput({ ...output, securityAssessment: 'REAL' })).toThrow();
  });
  it('rejects tactile/UV/tilt claims and authoritative prose', () => {
    expect(() =>
      parseSecurityOutput({
        ...output,
        observations: [{ feature: 'tactile', status: 'PRESENT', reason: 'I can feel it' }],
      }),
    ).toThrow();
    expect(() => parseSecurityOutput({ ...output, warnings: ['100% authentic'] })).toThrow();
  });
  it('requires high-resolution JPEG and accepted primary confidence', () => {
    expect(securityInputSchema.safeParse(input).success).toBe(true);
    expect(securityInputSchema.safeParse({ ...input, confidence: 0.89 }).success).toBe(false);
    expect(
      securityInputSchema.safeParse({
        ...input,
        front: { ...input.front, imageBase64: 'invalid'.repeat(50) },
      }).success,
    ).toBe(false);
  });
  it('accepts recovered multi-evidence consensus with secondary evidence even if standalone confidence is low', () => {
    const recoveredInput = {
      ...input,
      denomination: '20',
      confidence: 0.3739,
      decisionSource: 'THREE_WAY_CONSENSUS',
      scores: [0.3257, 0.3739, 0.2555, 0.0335, 0.0032, 0.0018, 0.0061, 0.0001],
      denominationAssessment: {
        denomination: 20,
        confidence: 'HIGH',
        evidence: ['Gandhi portrait', 'Numeral 20', 'Ashoka emblem'],
      },
    };
    expect(securityInputSchema.safeParse(recoveredInput).success).toBe(true);
  });
  it('returns unavailable without configured model/key without requesting Gemini', async () => {
    env.GEMINI_API_KEY = undefined;
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    expect(await analyzeVisualSecurity(securityInputSchema.parse(input))).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('directly generates security evidence and rejects malformed model output without a probe', async () => {
    env.GEMINI_API_KEY = 'test-server-only';
    env.GEMINI_MODEL = 'test-model';
    const fetcher = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{broken' }] } }],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetcher);
    expect(await analyzeVisualSecurity(securityInputSchema.parse(input))).toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toContain(':generateContent');
    expect(fetcher.mock.calls[0]?.[0]).not.toContain('test-server-only');
  });
  it('accepts validated generation and contains no mobile classifier tensor', async () => {
    env.GEMINI_API_KEY = 'test-server-only';
    env.GEMINI_MODEL = 'test-model';
    const fetcher = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] } },
          ],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetcher);
    expect(await analyzeVisualSecurity(securityInputSchema.parse(input))).toEqual(output);
    expect(JSON.parse(fetcher.mock.calls[0]?.[1].body).contents[0].parts[1].inlineData.data).toBe(
      input.front.imageBase64,
    );
  });
});
