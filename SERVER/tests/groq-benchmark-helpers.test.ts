import { describe, expect, it } from 'vitest';
import {
  benchmarkDenominationSchema,
  normalizeBenchmarkDenomination,
  extractGroqJson,
  groqStrictSchema,
  resetMilliseconds,
} from '../scripts/groqBenchmarkHelpers.js';

const valid = {
  currency_detected: true,
  denomination: 100,
  unsupported_2000: false,
  confidence: 0.95,
  reason: 'Visible 100 numeral',
};
const parse = (raw: unknown) =>
  benchmarkDenominationSchema.safeParse(normalizeBenchmarkDenomination(raw));

describe('Groq benchmark boundary and safety', () => {
  it('accepts canonical output', () => expect(parse(valid).success).toBe(true));
  it('normalizes an exact supported string denomination', () => {
    expect(parse({ ...valid, denomination: '100' })).toMatchObject({
      success: true,
      data: { denomination: 100 },
    });
  });
  it.each(['0.95', '95%'])('accepts unambiguous probability %s', (confidence) => {
    expect(parse({ ...valid, confidence })).toMatchObject({
      success: true,
      data: { confidence: 0.95 },
    });
  });
  it('accepts explicitly declared numeric percentage', () => {
    expect(parse({ ...valid, confidence: 95, confidenceScale: 'PERCENT' })).toMatchObject({
      success: true,
      data: { confidence: 0.95 },
    });
  });
  it('rejects ambiguous numeric percentage', () =>
    expect(parse({ ...valid, confidence: 95 }).success).toBe(false));
  it('rejects string 2000 rather than mapping it to a supported note', () =>
    expect(parse({ ...valid, denomination: '2000' }).success).toBe(false));
  it('requires null denomination when unsupported 2000 is true', () => {
    expect(parse({ ...valid, unsupported_2000: true }).success).toBe(false);
    expect(parse({ ...valid, denomination: null, unsupported_2000: true }).success).toBe(true);
  });
  it('requires null denomination and no unsupported flag for background', () => {
    expect(parse({ ...valid, currency_detected: false }).success).toBe(false);
    expect(parse({ ...valid, currency_detected: false, denomination: null }).success).toBe(true);
  });
  it('rejects missing fields', () => expect(parse({ denomination: 100 }).success).toBe(false));
  it('extracts fenced JSON', () => {
    expect(
      extractGroqJson({
        choices: [
          {
            finish_reason: 'stop',
            message: { content: '```json\n' + JSON.stringify(valid) + '\n```' },
          },
        ],
      }),
    ).toEqual(valid);
  });
  it.each(['length', 'content_filter'])(
    'rejects incomplete content with finish reason %s',
    (finish_reason) => {
      expect(() =>
        extractGroqJson({
          choices: [{ finish_reason, message: { content: JSON.stringify(valid) } }],
        }),
      ).toThrow();
    },
  );
  it('rejects empty content', () =>
    expect(() =>
      extractGroqJson({ choices: [{ finish_reason: 'stop', message: { content: '' } }] }),
    ).toThrow());
  it('strengthens outbound object constraints without mutating input', () => {
    const schema = {
      type: 'object',
      properties: { value: { type: 'number', minimum: 0, maximum: 1 } },
    };
    expect(groqStrictSchema(schema)).toEqual({
      ...schema,
      required: ['value'],
      additionalProperties: false,
    });
    expect(schema).not.toHaveProperty('required');
  });
  it('parses combined token-reset durations', () =>
    expect(resetMilliseconds('1m2.5s')).toBe(62500));
});
