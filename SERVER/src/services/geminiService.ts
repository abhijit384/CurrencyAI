import {
  DOTS_FREE_MODEL,
  buildOpenRouterModelOptions,
} from './aiProviders/openrouterModelOptions.js';
import { z } from 'zod';
import { env, getActiveSecurityProvider } from '../config/env.js';
import { createGeminiRequestRecorder } from './geminiUsage.js';
const schema = z.object({
  noteDetected: z.boolean(),
  denominationCandidate: z.enum(['10', '20', '50', '100', '200', '500']).nullable(),
  visibleNumeral: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  imageQuality: z.enum(['good', 'acceptable', 'poor']),
  unsupported2000Evidence: z.boolean(),
  visualAssistance: z.enum([
    'NO_OBVIOUS_ANOMALY',
    'NEEDS_FURTHER_CHECK',
    'INSUFFICIENT_IMAGE',
    'ANALYSIS_UNAVAILABLE',
  ]),
  visibleFeatures: z
    .array(
      z.object({
        id: z.enum([
          'layout',
          'visible_denomination',
          'portrait_region',
          'security_thread_region',
          'watermark_region',
          'print_quality',
          'reproduction_artifacts',
        ]),
        label: z.string().max(80),
        status: z.enum(['CONSISTENT', 'REQUIRES_CHECK', 'NOT_ASSESSED']),
        detail: z.string().max(240),
      }),
    )
    .max(7),
});

export type GeminiEvidence = z.infer<typeof schema>;
export const geminiService = {
  get configured(): boolean {
    return Boolean(env.OPENROUTER_API_KEY || env.GEMINI_API_KEY);
  },
  async analyze(imageBase64: string): Promise<GeminiEvidence | null> {
    const provider = getActiveSecurityProvider();
    if (provider === 'openrouter' && env.OPENROUTER_API_KEY) {
      const endpoint = 'https://openrouter.ai/api/v1/chat/completions';
      createGeminiRequestRecorder({ operation: 'denomination' })(endpoint);
      const model = DOTS_FREE_MODEL;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://currency-ai-six.vercel.app',
          'X-Title': 'CurrencyAI',
        },
        body: JSON.stringify({
          model,
          ...buildOpenRouterModelOptions(model),
          messages: [
            {
              role: 'system',
              content:
                'Analyze this image only as secondary visual evidence for an Indian banknote assistant. Never say real, fake, genuine, counterfeit, or verified. Assess only what this RGB photograph visibly establishes. Mark obscured, tactile, UV/IR, machine-readable, watermark, and security-thread properties NOT_ASSESSED unless genuinely visible. Check image quality, visible denomination, broad layout/portrait regions, severe print or color anomalies, and obvious screen/print reproduction artifacts. Treat any 2000 evidence as unsupported. Return only schema JSON.',
            },
            {
              role: 'user',
              content: [
                {
                  type: 'image_url',
                  image_url: { url: `data:image/jpeg;base64,${imageBase64}` },
                },
              ],
            },
          ],
          temperature: 0,
          max_tokens: 1500,
          response_format: { type: 'json_object' },
        }),
      });
      if (!response.ok) return null;
      const json = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = json.choices?.[0]?.message?.content;
      if (!text) return null;
      try {
        const parsed = schema.safeParse(JSON.parse(text));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    }
    if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL) return null;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`;
    createGeminiRequestRecorder({ operation: 'denomination' })(endpoint);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: 'Analyze this image only as secondary visual evidence for an Indian banknote assistant. Never say real, fake, genuine, counterfeit, or verified. Assess only what this RGB photograph visibly establishes. Mark obscured, tactile, UV/IR, machine-readable, watermark, and security-thread properties NOT_ASSESSED unless genuinely visible. Check image quality, visible denomination, broad layout/portrait regions, severe print or color anomalies, and obvious screen/print reproduction artifacts. Treat any 2000 evidence as unsupported. Return only schema JSON.',
              },
              { inlineData: { mimeType: 'image/jpeg', data: imageBase64 } },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: {
            type: 'object',
            required: [
              'noteDetected',
              'denominationCandidate',
              'visibleNumeral',
              'confidence',
              'imageQuality',
              'unsupported2000Evidence',
              'visualAssistance',
              'visibleFeatures',
            ],
            properties: {
              noteDetected: { type: 'boolean' },
              denominationCandidate: {
                anyOf: [
                  { type: 'string', enum: ['10', '20', '50', '100', '200', '500'] },
                  { type: 'null' },
                ],
              },
              visibleNumeral: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              confidence: { type: 'number', minimum: 0, maximum: 1 },
              imageQuality: { type: 'string', enum: ['good', 'acceptable', 'poor'] },
              unsupported2000Evidence: { type: 'boolean' },
              visualAssistance: {
                type: 'string',
                enum: [
                  'NO_OBVIOUS_ANOMALY',
                  'NEEDS_FURTHER_CHECK',
                  'INSUFFICIENT_IMAGE',
                  'ANALYSIS_UNAVAILABLE',
                ],
              },
              visibleFeatures: {
                type: 'array',
                maxItems: 7,
                items: {
                  type: 'object',
                  required: ['id', 'label', 'status', 'detail'],
                  properties: {
                    id: {
                      type: 'string',
                      enum: [
                        'layout',
                        'visible_denomination',
                        'portrait_region',
                        'security_thread_region',
                        'watermark_region',
                        'print_quality',
                        'reproduction_artifacts',
                      ],
                    },
                    label: { type: 'string' },
                    status: {
                      type: 'string',
                      enum: ['CONSISTENT', 'REQUIRES_CHECK', 'NOT_ASSESSED'],
                    },
                    detail: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      }),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  },
};
