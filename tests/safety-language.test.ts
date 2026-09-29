import { describe, expect, it } from 'vitest';
import { SuspiciousNoteAnalysisService } from '@/services/SuspiciousNoteAnalysisService';
describe('visual assistance wording', () => { it('never produces authenticity claims', () => { const service = new SuspiciousNoteAnalysisService(); const values = ['NO_OBVIOUS_ANOMALY','NEEDS_FURTHER_CHECK','INSUFFICIENT_IMAGE','ANALYSIS_UNAVAILABLE'] as const; const text = values.map((v) => service.fromGemini(v).message).join(' ').toUpperCase(); for (const forbidden of ['REAL','FAKE','GENUINE','COUNTERFEIT']) expect(text).not.toContain(forbidden); }); });
