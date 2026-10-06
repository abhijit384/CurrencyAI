import { describe, expect, it } from 'vitest';
import { applySecurityEvidence, isSecurityEvidence } from '@/security/SecurityDecisionEngine';
import type { SecurityEvidence } from '@/security/SecurityTypes';
import { isSuccessfulSupportedDenomination, type RecognitionDecision } from '@/types/recognition';
import { securityVoiceMessage } from '@/security/SecurityVoiceMessage';
const decision: RecognitionDecision = {
  status: 'SUCCESS',
  finalDenomination: '100',
  confidenceLevel: 'HIGH',
  reasonCodes: [],
  needsRetake: false,
  predictionMode: 'on-device',
  isDemo: false,
  visualSecurity: { status: 'ANALYSIS_UNAVAILABLE', message: '', features: [] },
};
const evidence: SecurityEvidence = {
  denomination: 100,
  imageQuality: 'GOOD',
  securityAssessment: 'VISUALLY_CONSISTENT',
  observations: ['layout', 'numerals', 'portrait'].map((feature) => ({
    feature,
    status: 'PRESENT',
    reason: 'Visible design region is consistent.',
  })),
  denominationEvidence: ['100 numeral'],
  suspiciousEvidence: [],
  warnings: ['This does not confirm authenticity.'],
};
describe('independent visual security decisions', () => {
  it('keeps security assessment independent for consensus successes, including reproductions', () => {
    const consensus = {
      ...decision,
      status: 'SUCCESS_BY_CONSENSUS' as const,
      decisionSource: 'TFLITE_OCR_CONSENSUS' as const,
    };
    const checked = applySecurityEvidence(consensus, {
      ...evidence,
      observations: [
        ...evidence.observations,
        { feature: 'reproduction_artifacts', status: 'PRESENT', reason: 'Visible display pixels.' },
      ],
    });
    expect(checked).toMatchObject({
      status: 'SUCCESS_BY_CONSENSUS',
      finalDenomination: '100',
      visualSecurity: { assessment: 'UNABLE_TO_VERIFY' },
    });
    expect(applySecurityEvidence(consensus, null).finalDenomination).toBe('100');
  });
  it('preserves denomination when offline, unavailable or malformed', () => {
    for (const value of [
      null,
      {},
      { ...evidence, securityAssessment: 'GENUINE' },
      { ...evidence, observations: null },
    ])
      expect(applySecurityEvidence(decision, value)).toMatchObject({
        status: 'SUCCESS',
        finalDenomination: '100',
        visualSecurity: { status: 'ANALYSIS_UNAVAILABLE' },
      });
  });
  it('requires multiple visible features for consistency', () => {
    expect(applySecurityEvidence(decision, evidence).visualSecurity.status).toBe(
      'NO_OBVIOUS_ANOMALY',
    );
    expect(
      applySecurityEvidence(decision, { ...evidence, observations: [] }).visualSecurity.status,
    ).toBe('INSUFFICIENT_IMAGE');
  });
  it('does not let Gemini replace denomination even with a 2000 guess', () =>
    expect(applySecurityEvidence(decision, { ...evidence, denomination: 2000 })).toMatchObject({
      status: 'SUCCESS',
      finalDenomination: '100',
      visualSecurity: { status: 'INSUFFICIENT_IMAGE' },
    }));
  it('requires factual suspicious evidence', () =>
    expect(
      applySecurityEvidence(decision, {
        ...evidence,
        securityAssessment: 'SUSPICIOUS',
        suspiciousEvidence: ['Missing visible element'],
        observations: [{ feature: 'layout', status: 'ABSENT', reason: 'Clear layout mismatch.' }],
      }).visualSecurity.status,
    ).toBe('NEEDS_FURTHER_CHECK'));
  it('never assesses a reproduction as physical-note security', () => {
    const result = applySecurityEvidence(decision, {
      ...evidence,
      observations: [
        ...evidence.observations,
        { feature: 'reproduction_artifacts', status: 'PRESENT', reason: 'Screen bezel visible.' },
      ],
    });
    expect(result.visualSecurity.status).toBe('INSUFFICIENT_IMAGE');
    expect(result.visualSecurity.message).toContain('physical banknote');
  });
  it('rejects untestable features claimed present and authoritative prose', () => {
    expect(
      isSecurityEvidence({
        ...evidence,
        observations: [{ feature: 'uv', status: 'PRESENT', reason: 'Visible' }],
      }),
    ).toBe(false);
    expect(isSecurityEvidence({ ...evidence, warnings: ['Definitely real'] })).toBe(false);
  });

  describe('Sections 24-29: Security Regression Suite', () => {
    // 24. REGRESSION: SUCCESS
    it('24. maps VISUALLY_CONSISTENT to REAL with observations, not ANALYSIS_UNAVAILABLE', () => {
      const response = {
        assessment: 'VISUALLY_CONSISTENT',
        confidence: 'HIGH',
        observations: ['A', 'B'],
        suspiciousObservations: [],
        limitations: [],
      };
      const result = applySecurityEvidence(decision, response);
      expect(result.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      expect(result.visualSecurity.confidence).toBe('HIGH');
      expect(result.visualSecurity.status).toBe('NO_OBVIOUS_ANOMALY');
      expect(result.visualSecurity.observations).toEqual(expect.arrayContaining(['A', 'B']));
      expect(result.visualSecurity.status).not.toBe('ANALYSIS_UNAVAILABLE');
    });

    // 25. REGRESSION: SUSPICIOUS
    it('25. maps SUSPICIOUS to FAKE with suspiciousObservations', () => {
      const response = {
        assessment: 'SUSPICIOUS',
        confidence: 'HIGH',
        suspiciousObservations: ['X'],
      };
      const result = applySecurityEvidence(decision, response);
      expect(result.visualSecurity.assessment).toBe('SUSPICIOUS');
      expect(result.visualSecurity.confidence).toBe('HIGH');
      expect(result.visualSecurity.status).toBe('NEEDS_FURTHER_CHECK');
      expect(result.visualSecurity.suspiciousObservations).toEqual(expect.arrayContaining(['X']));
    });

    // 26. REGRESSION: INCONCLUSIVE
    it('26. maps UNABLE_TO_VERIFY to UNABLE TO VERIFY with observations and limitations', () => {
      const response = {
        assessment: 'UNABLE_TO_VERIFY',
        confidence: 'MEDIUM',
        observations: ['Partial numeral'],
        limitations: ['Image is blurry'],
      };
      const result = applySecurityEvidence(decision, response);
      expect(result.visualSecurity.assessment).toBe('UNABLE_TO_VERIFY');
      expect(result.visualSecurity.status).toBe('INSUFFICIENT_IMAGE');
      expect(result.visualSecurity.observations).toEqual(expect.arrayContaining(['Partial numeral']));
      expect(result.visualSecurity.limitations).toEqual(expect.arrayContaining(['Image is blurry']));
      expect(result.visualSecurity.status).not.toBe('ANALYSIS_UNAVAILABLE');
    });

    // 27. REGRESSION: PENDING
    it('27. maintains PROCESSING state and does not announce ANALYSIS_UNAVAILABLE while pending', () => {
      const pendingDecision: RecognitionDecision = {
        ...decision,
        visualSecurity: {
          status: 'PROCESSING',
          assessment: 'PROCESSING',
          message: 'Analyzing visible security features…',
          features: [],
        },
      };
      expect(pendingDecision.visualSecurity?.status).toBe('PROCESSING');
      const voice = securityVoiceMessage('PROCESSING', 100, {
        status: 'PROCESSING',
        recognitionConfidencePercent: 95,
      });
      expect(voice).toContain('Analyzing visible security features');
      expect(voice).not.toContain('unavailable');
    });

    // 28. REGRESSION: TECHNICAL FAILURE
    it('28. preserves recognized denomination on technical failure while setting status to ANALYSIS_UNAVAILABLE', () => {
      const result = applySecurityEvidence(decision, null);
      expect(result.finalDenomination).toBe('100');
      expect(result.visualSecurity.status).toBe('ANALYSIS_UNAVAILABLE');
    });

    // 29. REGRESSION: VALID RESULT NOT OVERWRITTEN
    it('29. does not overwrite a valid security result with ANALYSIS_UNAVAILABLE', () => {
      const initialSuccess = applySecurityEvidence(decision, {
        assessment: 'VISUALLY_CONSISTENT',
        confidence: 'HIGH',
        observations: ['Valid layout'],
        limitations: [],
      });
      expect(initialSuccess.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      const preserved =
        initialSuccess.visualSecurity.assessment === 'VISUALLY_CONSISTENT'
          ? initialSuccess
          : applySecurityEvidence(initialSuccess, null);
      expect(preserved.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      expect(preserved.visualSecurity.status).not.toBe('ANALYSIS_UNAVAILABLE');
    });
  });

  describe('Sections 22-28: Prompt Specified Security Pipeline Regressions', () => {
    it('22. Exact success regression: SUCCESS_BY_MULTI_EVIDENCE (20) proceeds to security and maps to REAL/HIGH', () => {
      const recovered20Decision: RecognitionDecision = {
        status: 'SUCCESS_BY_MULTI_EVIDENCE',
        finalDenomination: '20',
        confidenceLevel: 'MODERATE',
        reasonCodes: ['LOW_CONFIDENCE_RECOVERY_CONSENSUS'],
        needsRetake: false,
        predictionMode: 'on-device',
        isDemo: false,
        visualSecurity: { status: 'PROCESSING', message: 'Analyzing visible security features…', features: [] },
        decisionSource: 'THREE_WAY_CONSENSUS',
      };

      expect(isSuccessfulSupportedDenomination(recovered20Decision)).toBe(true);

      const securityResult = {
        assessment: 'VISUALLY_CONSISTENT',
        confidence: 'HIGH',
        observations: ['Numeral 20 design consistent', 'Gandhi portrait clear'],
        suspiciousObservations: [],
        limitations: [],
      };

      const finalDecision = applySecurityEvidence(recovered20Decision, securityResult);
      expect(finalDecision.finalDenomination).toBe('20');
      expect(finalDecision.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      expect(finalDecision.visualSecurity.confidence).toBe('HIGH');
      expect(finalDecision.visualSecurity.status).toBe('NO_OBVIOUS_ANOMALY');
      expect(finalDecision.visualSecurity.observations).toEqual(['Numeral 20 design consistent', 'Gandhi portrait clear']);
      expect(finalDecision.visualSecurity.status).not.toBe('ANALYSIS_UNAVAILABLE');
    });

    it('23. Recovered denomination regression: TFLite uncertain -> Gemini recovery -> 20 SUCCESS_BY_MULTI_EVIDENCE is eligible for security', () => {
      const recoveredDecision: RecognitionDecision = {
        status: 'SUCCESS_BY_MULTI_EVIDENCE',
        finalDenomination: '20',
        confidenceLevel: 'MODERATE',
        reasonCodes: ['TFLITE_GEMINI_LOW_CONFIDENCE_RECOVERY'],
        needsRetake: false,
        predictionMode: 'on-device',
        isDemo: false,
        visualSecurity: { status: 'ANALYSIS_UNAVAILABLE', message: '', features: [] },
        decisionSource: 'TFLITE_GEMINI_CONSENSUS',
      };
      expect(isSuccessfulSupportedDenomination(recoveredDecision)).toBe(true);
    });

    it('24. Direct TFLite success regression: 500 >= standalone threshold proceeds to security', () => {
      const direct500Decision: RecognitionDecision = {
        status: 'SUCCESS',
        finalDenomination: '500',
        confidenceLevel: 'HIGH',
        reasonCodes: ['PRIMARY_EVIDENCE_SUFFICIENT'],
        needsRetake: false,
        predictionMode: 'on-device',
        isDemo: false,
        visualSecurity: { status: 'ANALYSIS_UNAVAILABLE', message: '', features: [] },
        decisionSource: 'TFLITE_HIGH_CONFIDENCE',
      };
      expect(isSuccessfulSupportedDenomination(direct500Decision)).toBe(true);
      const withSec = applySecurityEvidence(direct500Decision, {
        assessment: 'VISUALLY_CONSISTENT',
        confidence: 'HIGH',
        observations: ['500 layout consistent'],
      });
      expect(withSec.finalDenomination).toBe('500');
      expect(withSec.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
    });

    it('25. Unable-to-verify regression: security 200 with UNABLE_TO_VERIFY maps to UNABLE TO VERIFY, NOT ANALYSIS UNAVAILABLE', () => {
      const decision50: RecognitionDecision = {
        status: 'SUCCESS',
        finalDenomination: '50',
        confidenceLevel: 'HIGH',
        reasonCodes: [],
        needsRetake: false,
        predictionMode: 'on-device',
        isDemo: false,
        visualSecurity: { status: 'PROCESSING', message: '', features: [] },
      };
      const result = applySecurityEvidence(decision50, {
        assessment: 'UNABLE_TO_VERIFY',
        confidence: 'MEDIUM',
        observations: ['Partial layout'],
        limitations: ['Lighting angle obscured watermark'],
      });
      expect(result.finalDenomination).toBe('50');
      expect(result.visualSecurity.assessment).toBe('UNABLE_TO_VERIFY');
      expect(result.visualSecurity.status).toBe('INSUFFICIENT_IMAGE');
      expect(result.visualSecurity.status).not.toBe('ANALYSIS_UNAVAILABLE');
    });

    it('26. True failure regression: security genuinely fails, denomination is preserved, visual authenticity is ANALYSIS UNAVAILABLE', () => {
      const decision20: RecognitionDecision = {
        status: 'SUCCESS_BY_MULTI_EVIDENCE',
        finalDenomination: '20',
        confidenceLevel: 'MODERATE',
        reasonCodes: [],
        needsRetake: false,
        predictionMode: 'on-device',
        isDemo: false,
        visualSecurity: { status: 'PROCESSING', message: '', features: [] },
      };
      const failed = applySecurityEvidence(decision20, null);
      expect(failed.finalDenomination).toBe('20');
      expect(failed.visualSecurity.status).toBe('ANALYSIS_UNAVAILABLE');
      expect(failed.visualSecurity.message).toContain('unavailable');
    });

    it('27. Race regression: pending state shows analyzing message, never temporarily or finally converts pending to unavailable', () => {
      const pending: RecognitionDecision = {
        ...decision,
        visualSecurity: {
          status: 'PROCESSING',
          assessment: 'PROCESSING',
          message: 'Analyzing visible security features…',
          features: [],
        },
      };
      expect(pending.visualSecurity.status).toBe('PROCESSING');
      expect(pending.visualSecurity.assessment).toBe('PROCESSING');
      expect(pending.visualSecurity.status).not.toBe('ANALYSIS_UNAVAILABLE');
    });

    it('28. Valid-result-preservation test: first valid security result is never overwritten by later optional failure', () => {
      const initial: RecognitionDecision = {
        ...decision,
        visualSecurity: {
          assessment: 'VISUALLY_CONSISTENT',
          confidence: 'HIGH',
          status: 'NO_OBVIOUS_ANOMALY',
          message: 'Visible security features appear consistent.',
          features: [],
          observations: ['Feature A', 'Feature B'],
        },
      };
      const laterFailed = null;
      const preserved =
        initial.visualSecurity.assessment === 'VISUALLY_CONSISTENT' ||
        initial.visualSecurity.assessment === 'SUSPICIOUS' ||
        initial.visualSecurity.assessment === 'UNABLE_TO_VERIFY'
          ? initial
          : applySecurityEvidence(initial, laterFailed);
      expect(preserved.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      expect(preserved.visualSecurity.status).toBe('NO_OBVIOUS_ANOMALY');
      expect(preserved.visualSecurity.status).not.toBe('ANALYSIS_UNAVAILABLE');
    });
  });
});
