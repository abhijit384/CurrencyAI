import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { accessToken } from './fixtures/accessToken.js';
import { denominationInputSchema } from '../src/validators/denomination.js';
import { denominationOutputSchema } from '../src/validators/denominationAssessment.js';
import { securityInputSchema } from '../src/validators/security.js';
import { analyzeDenominationEvidence } from '../src/services/denominationEvidenceService.js';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app/createApp.js';
const classes = ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'];
const scores = [0.01, 0.01, 0.358, 0.59, 0.01, 0.01, 0.005, 0.007];
const ocr = {
  rawText: 'RESERVE BANK OF INDIA\n100\n100',
  detectedNumerals: ['100'],
  denominationCandidate: '100',
  confidenceOrNull: 0.84,
  unsupported2000Evidence: false,
  denominationEvidence: {
    detectedDenominations: [100],
    primaryDenomination: 100,
    reliability: 'STRONG',
    reliableDenominations: [100],
    rawRelevantText: ['100', '100'],
    reasonCodes: ['CONTEXTUAL_NATIVE_OCR'],
  },
};
const payload = {
  front: { imageBase64: '/9j/' + 'A'.repeat(200), width: 1800, height: 850 },
  predictions: classes.map((className, i) => ({ className, score: scores[i] })),
  ocr,
  quality: {
    acceptable: true,
    blurScore: null,
    brightness: 'unknown',
    contrast: 'unknown',
    glareDetected: false,
    noteCoverage: null,
    perspectiveAcceptable: null,
    multipleNotesLikely: false,
    reasonCodes: [],
  },
};
const assessment = {
  detected: 100,
  confidence: 'HIGH',
  visibleNumeral: '100',
  visibleEvidence: ['Large 100 numeral.', 'One hundred rupees denomination words.'],
};
const original = { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL };
afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_MODEL = original.model;
  vi.unstubAllGlobals();
});
describe('separate secondary denomination evidence', () => {
  it('accepts the exact physical 20 distribution for recovery with no OCR', () => {
    const scores20 = [
      0.32573357224464417, 0.37389180064201355, 0.25555452704429626, 0.033571816980838776,
      0.003234202507088331, 0.0018194004666047227, 0.006124875042587519, 0.00006983093044254929,
    ];
    expect(
      denominationInputSchema.safeParse({
        ...payload,
        ocr: null,
        predictions: classes.map((className, i) => ({ className, score: scores20[i] })),
      }).success,
    ).toBe(true);
    expect(
      securityInputSchema.safeParse({
        front: payload.front,
        quality: payload.quality,
        ocr: null,
        confidence: scores20[1],
        scores: scores20,
        denomination: '20',
        decisionSource: 'TFLITE_GEMINI_CONSENSUS',
        denominationAssessment: {
          denomination: 20,
          confidence: 'HIGH',
          evidence: ['Visible numeral 20', 'Twenty rupees text'],
        },
      }).success,
    ).toBe(true);
  });
  it('rejects conflicting aliases and visible numerals in the canonical response', () => {
    expect(
      denominationOutputSchema.safeParse({
        denominationAssessment: { ...assessment, denomination: 500 },
      }).success,
    ).toBe(false);
    expect(
      denominationOutputSchema.safeParse({
        denominationAssessment: { ...assessment, visibleNumeral: '500' },
      }).success,
    ).toBe(false);
  });
  it('requires authentication before accepting an image', async () => {
    expect((await request(createApp()).post('/analysis/denomination').send(payload)).status).toBe(
      401,
    );
  });
  it('bounds uploads, requires all eight ordered classes and rejects unusable primary evidence', () => {
    expect(denominationInputSchema.safeParse(payload).success).toBe(true);
    expect(
      denominationInputSchema.safeParse({
        ...payload,
        predictions: payload.predictions.slice(0, 2),
      }).success,
    ).toBe(false);
    expect(
      denominationInputSchema.safeParse({
        ...payload,
        predictions: [...payload.predictions].reverse(),
      }).success,
    ).toBe(false);
    expect(
      denominationInputSchema.safeParse({
        ...payload,
        predictions: classes.map((className, i) => ({ className, score: i === 7 ? 0.9 : 0.01 })),
      }).success,
    ).toBe(false);
    expect(
      denominationInputSchema.safeParse({ ...payload, front: { ...payload.front, width: 100 } })
        .success,
    ).toBe(false);
  });
  it('rejects malformed response, extra/security keys, wrong enums and authenticity prose', () => {
    expect(denominationOutputSchema.safeParse({ denominationAssessment: assessment }).success).toBe(
      true,
    );
    for (const invalid of [
      { denominationAssessment: { ...assessment, confidence: 'CERTAIN' } },
      { denominationAssessment: assessment, securityAssessment: 'GENUINE' },
      { denominationAssessment: { ...assessment, visibleEvidence: ['It is genuine.'] } },
    ])
      expect(denominationOutputSchema.safeParse(invalid).success).toBe(false);
  });
  it('does not call the network without key/model', async () => {
    env.GEMINI_API_KEY = undefined;
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    expect(await analyzeDenominationEvidence(denominationInputSchema.parse(payload))).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('asks for independent high-resolution evidence and validates the structured output', async () => {
    env.GEMINI_API_KEY = 'test-key';
    env.GEMINI_MODEL = 'test-model';
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [{ text: JSON.stringify({ denominationAssessment: assessment }) }],
                },
              },
            ],
          }),
        ),
      );
    vi.stubGlobal('fetch', fetcher);
    expect(await analyzeDenominationEvidence(denominationInputSchema.parse(payload))).toEqual({
      denominationAssessment: assessment,
    });
    const body = JSON.parse(fetcher.mock.calls[1]?.[1].body);
    expect(body.contents[0].parts[1].inlineData.data).toBe(payload.front.imageBase64);
    expect(body.systemInstruction.parts[0].text).toContain('Do not blindly follow');
    expect(JSON.parse(body.contents[0].parts[0].text).tflite).toBeUndefined();
    expect(JSON.parse(body.contents[0].parts[0].text).ocr).toBeUndefined();
    expect(String(fetcher.mock.calls[0]?.[0])).not.toContain('test-key');
  });
  it.each([
    '{broken',
    JSON.stringify({ denominationAssessment: { ...assessment, confidence: 0.99 } }),
  ])('rejects generated malformed JSON/schema', async (text) => {
    env.GEMINI_API_KEY = 'test-key';
    env.GEMINI_MODEL = 'test-model';
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] })),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }],
            }),
          ),
        ),
    );
    const failure = vi.fn();
    expect(
      await analyzeDenominationEvidence(denominationInputSchema.parse(payload), failure),
    ).toBeNull();
    expect(failure).toHaveBeenCalledWith(
      text === '{broken' ? 'GEMINI_INVALID_RESPONSE' : 'GEMINI_SCHEMA_ERROR',
    );
  });
  it('allows security for accepted local consensus but never weak standalone scores', () => {
    const body = {
      front: payload.front,
      denomination: '100',
      confidence: 0.59,
      ocr,
      quality: payload.quality,
      decisionSource: 'TFLITE_OCR_CONSENSUS',
      scores,
    };
    expect(securityInputSchema.safeParse(body).success).toBe(true);
    expect(securityInputSchema.safeParse({ ...body, decisionSource: undefined }).success).toBe(
      false,
    );
    expect(
      securityInputSchema.safeParse({
        ...body,
        ocr: { ...ocr, denominationEvidence: { ...ocr.denominationEvidence, reliability: 'WEAK' } },
      }).success,
    ).toBe(false);
    expect(
      securityInputSchema.safeParse({
        ...body,
        scores: [0, 0, 0.54, 0.55, 0, 0, 0, 0],
        confidence: 0.55,
      }).success,
    ).toBe(false);
  });
  it('allows security after the explicit multi-evidence rule only with the secondary facts', () => {
    const body = {
      front: payload.front,
      denomination: '100',
      confidence: 0.475,
      ocr,
      quality: payload.quality,
      decisionSource: 'MULTI_EVIDENCE',
      scores: [0.475, 0.099, 0.083, 0.327, 0.004, 0.004, 0.004, 0.004],
      denominationAssessment: assessment,
    };
    expect(securityInputSchema.safeParse(body).success).toBe(true);
    expect(
      securityInputSchema.safeParse({
        ...body,
        denominationAssessment: { ...assessment, confidence: 'MEDIUM' },
      }).success,
    ).toBe(false);
  });
  describe('mobile/server contract validation (Task 11)', () => {
    const realVivoPayload = {
      front: {
        imageBase64: '/9j/' + 'B'.repeat(250),
        width: 1920,
        height: 1080,
        mimeType: 'image/jpeg' as const,
      },
      predictions: [
        { className: '10' as const, score: 0.005 },
        { className: '20' as const, score: 0.005 },
        { className: '50' as const, score: 0.3664285839 },
        { className: '100' as const, score: 0.6139785647 },
        { className: '200' as const, score: 0.003 },
        { className: '500' as const, score: 0.003 },
        { className: 'UNSUPPORTED_2000' as const, score: 0.001 },
        { className: 'OTHER_INVALID' as const, score: 0.0025928514 },
      ],
      ocr: {
        rawText:
          '1AL 350018\n50\nMAHATMACANDHA\nRESERVE BANK OF INDIA\nANNITLUD OY H CUNTIAL OOVN\n750\n1AL 350018',
        detectedNumerals: ['50'],
        denominationCandidate: '50' as const,
        confidenceOrNull: 0.72265625,
        unsupported2000Evidence: false,
        denominationEvidence: {
          detectedDenominations: [50],
          primaryDenomination: 50,
          reliability: 'WEAK' as const,
          confidence: 0.72265625,
          evidence: [
            {
              raw: '50',
              normalized: '50',
              type: 'NUMERAL' as const,
              confidence: 0.72265625,
            },
          ],
          reliableDenominations: [],
          rawRelevantText: ['50'],
          reasonCodes: ['PARSED_CURRENCY_NUMERALS'],
        },
      },
      quality: {
        acceptable: true,
        blurScore: null,
        brightness: 'good' as const,
        contrast: 'good' as const,
        glareDetected: false,
        noteCoverage: null,
        perspectiveAcceptable: null,
        multipleNotesLikely: false,
        reasonCodes: [],
      },
    };

    it('1. accepts valid high-res JPEG Base64 request with mimeType and evidence tokens', () => {
      expect(denominationInputSchema.safeParse(realVivoPayload).success).toBe(true);
    });

    it('2 & 3. accepts exact Vivo V20 TFLite 100/50 evidence + weak OCR 50 evidence', () => {
      const parsed = denominationInputSchema.safeParse(realVivoPayload);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.predictions[3]!.className).toBe('100');
        expect(parsed.data.predictions[3]!.score).toBeCloseTo(0.6139785647);
        expect(parsed.data.ocr?.denominationEvidence?.primaryDenomination).toBe(50);
        expect(parsed.data.ocr?.denominationEvidence?.reliability).toBe('WEAK');
      }
    });

    it('4. accepts OCR with null primaryDenomination and null OCR', () => {
      const nullPrimary = {
        ...realVivoPayload,
        ocr: {
          ...realVivoPayload.ocr,
          denominationCandidate: null,
          denominationEvidence: {
            ...realVivoPayload.ocr.denominationEvidence,
            primaryDenomination: null,
            reliability: 'NONE' as const,
          },
        },
      };
      expect(denominationInputSchema.safeParse(nullPrimary).success).toBe(true);

      const nullOcr = { ...realVivoPayload, ocr: null };
      expect(denominationInputSchema.safeParse(nullOcr).success).toBe(true);
    });

    it('5. rejects missing front image', () => {
      const missingImage = { ...realVivoPayload, front: undefined };
      expect(denominationInputSchema.safeParse(missingImage).success).toBe(false);
    });

    it('6. rejects malformed Base64 not starting with JPEG signature', () => {
      const badBase64 = {
        ...realVivoPayload,
        front: { ...realVivoPayload.front, imageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAE' },
      };
      expect(denominationInputSchema.safeParse(badBase64).success).toBe(false);
    });

    it('7. rejects invalid denomination class in predictions', () => {
      const badClass = {
        ...realVivoPayload,
        predictions: realVivoPayload.predictions.map((p, i) =>
          i === 0 ? { ...p, className: 'INVALID_CLASS' as any } : p,
        ),
      };
      expect(denominationInputSchema.safeParse(badClass).success).toBe(false);
    });

    it('8. rejects invalid confidence score > 1', () => {
      const badConfidence = {
        ...realVivoPayload,
        predictions: realVivoPayload.predictions.map((p, i) =>
          i === 3 ? { ...p, score: 1.25 } : p,
        ),
      };
      expect(denominationInputSchema.safeParse(badConfidence).success).toBe(false);
    });

    it('9. preserves ₹2000 evidence rejection in denominationInputSchema', () => {
      const ocr2000 = {
        ...realVivoPayload,
        ocr: {
          ...realVivoPayload.ocr,
          unsupported2000Evidence: true,
          denominationCandidate: null,
        },
      };
      expect(denominationInputSchema.safeParse(ocr2000).success).toBe(false);
    });

    it('10. normalizes data:image/jpeg;base64,... and base64 with Android newlines', () => {
      const dataUriAndNewlines = {
        ...realVivoPayload,
        front: {
          ...realVivoPayload.front,
          imageBase64:
            'data:image/jpeg;base64,/9j/' + 'C'.repeat(120) + '\r\n  \n' + 'C'.repeat(120),
        },
      };
      expect(denominationInputSchema.safeParse(dataUriAndNewlines).success).toBe(true);
    });

    it('11. passes server validation via POST /analysis/denomination with valid auth and real Vivo payload', async () => {
      env.GEMINI_API_KEY = 'test-key';
      env.GEMINI_MODEL = 'gemini-3.5-flash';
      const authToken = accessToken('user-vivo-test');
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ supportedGenerationMethods: ['generateContent'] })),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: {
                    parts: [{ text: JSON.stringify({ denominationAssessment: assessment }) }],
                  },
                },
              ],
            }),
          ),
        );
      vi.stubGlobal('fetch', fetcher);

      const res = await request(createApp())
        .post('/analysis/denomination')
        .set('Authorization', `Bearer ${authToken}`)
        .send(realVivoPayload);

      expect(res.status).toBe(200);
      expect(res.body.denominationAssessment).toBeDefined();
      expect(res.body.denominationAssessment.detected).toBe(100);
    });
  });
});


describe('combined denomination security response boundary', () => {
  async function analyze(output: unknown) {
    env.GEMINI_API_KEY = 'test-key';
    env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] } }],
    })));
    vi.stubGlobal('fetch', fetcher);
    const result = await analyzeDenominationEvidence(denominationInputSchema.parse(payload), undefined, {}, undefined, { verifyCapability: false });
    expect(fetcher).toHaveBeenCalledOnce();
    return result;
  }
  it.each(['top-level', 'nested'])('normalizes optional %s security prose without changing assessment', async (location) => {
    const security = { documentType: 'NORMAL_BANKNOTE', assessment: 'SUSPICIOUS', observations: ['The layout resembles genuine currency.'], suspiciousObservations: ['A fake-looking emblem is visible.'], limitations: ['Cannot confirm authentic printing.'] };
    const output = location === 'nested'
      ? { denominationAssessment: { ...assessment, securityAssessment: security } }
      : { denominationAssessment: assessment, securityAssessment: security };
    const result = await analyze(output);
    expect(result?.denominationAssessment.detected).toBe(100);
    const block = location === 'nested' ? result?.denominationAssessment.securityAssessment : result?.securityAssessment;
    expect(block).toMatchObject({ documentType: 'NORMAL_BANKNOTE', assessment: 'SUSPICIOUS', observations: ['The layout resembles standard currency.'], suspiciousObservations: ['A anomalous-looking emblem is visible.'], limitations: ['Cannot confirm standard printing.'] });
  });
  it('drops malformed optional security without inventing an assessment or losing denomination', async () => {
    const result = await analyze({ denominationAssessment: { ...assessment, securityAssessment: { assessment: 'REAL' } }, securityAssessment: 'GENUINE' });
    expect(result?.denominationAssessment.detected).toBe(100);
    expect(result?.securityAssessment).toBeUndefined();
    expect(result?.denominationAssessment.securityAssessment).toBeUndefined();
  });
  it('keeps specimen precedence even when optional reasons contain authenticity words', async () => {
    const result = await analyze({ denominationAssessment: assessment, securityAssessment: { documentType: 'SPECIMEN_OR_SAMPLE', assessment: 'VISUALLY_CONSISTENT', suspiciousObservations: ['SPECIMEN is printed over an otherwise genuine-looking design.'] } });
    expect(result?.securityAssessment).toMatchObject({ documentType: 'SPECIMEN_OR_SAMPLE', assessment: 'UNABLE_TO_VERIFY' });
  });
  it('still rejects unsafe core denomination evidence', async () => {
    expect(await analyze({ denominationAssessment: { ...assessment, visibleEvidence: ['This note is genuine.'] } })).toBeNull();
  });
});
