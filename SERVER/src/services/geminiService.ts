import { z } from 'zod';
import { env } from '../config/env.js';
const schema = z.object({ noteDetected: z.boolean(), denominationCandidate: z.enum(['10','20','50','100','200','500']).nullable(), visibleNumeral: z.string().nullable(), confidence: z.number().min(0).max(1), imageQuality: z.enum(['good','acceptable','poor']), unsupported2000Evidence: z.boolean(), visualAssistance: z.enum(['NO_OBVIOUS_ANOMALY','NEEDS_FURTHER_CHECK','INSUFFICIENT_IMAGE','ANALYSIS_UNAVAILABLE']) });
export type GeminiEvidence = z.infer<typeof schema>;
export const geminiService = {
  configured: Boolean(env.GEMINI_API_KEY),
  async analyze(imageBase64: string): Promise<GeminiEvidence | null> {
    if (!env.GEMINI_API_KEY) return null;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: 'Analyze this image as secondary evidence only. Never claim authenticity. Identify visible Indian rupee denomination evidence, especially 2000. Return only schema JSON.' }, { inlineData: { mimeType: 'image/jpeg', data: imageBase64 } }] }], generationConfig: { responseMimeType: 'application/json', responseJsonSchema: { type: 'object', required: ['noteDetected','denominationCandidate','visibleNumeral','confidence','imageQuality','unsupported2000Evidence','visualAssistance'], properties: { noteDetected: { type: 'boolean' }, denominationCandidate: { anyOf: [{ type: 'string', enum: ['10','20','50','100','200','500'] }, { type: 'null' }] }, visibleNumeral: { anyOf: [{ type: 'string' }, { type: 'null' }] }, confidence: { type: 'number', minimum: 0, maximum: 1 }, imageQuality: { type: 'string', enum: ['good','acceptable','poor'] }, unsupported2000Evidence: { type: 'boolean' }, visualAssistance: { type: 'string', enum: ['NO_OBVIOUS_ANOMALY','NEEDS_FURTHER_CHECK','INSUFFICIENT_IMAGE','ANALYSIS_UNAVAILABLE'] } } } } }) });
    if (!response.ok) return null; const json = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }; const text = json.candidates?.[0]?.content?.parts?.[0]?.text; if (!text) return null; const parsed = schema.safeParse(JSON.parse(text)); return parsed.success ? parsed.data : null;
  },
};
