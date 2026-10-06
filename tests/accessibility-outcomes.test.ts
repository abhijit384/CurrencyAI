import { describe, expect, it } from 'vitest';
import {
  measuredCameraState,
  cameraVoiceCopy,
  type CameraMeasurement,
} from '@/accessibility/CameraVoiceStateMachine';
import { historyLabel } from '@/accessibility/historyLabel';
import { authErrorMessage } from '@/accessibility/authErrorMessage';
import { securityVoiceMessage } from '@/security/SecurityVoiceMessage';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { qualityGuidance } from '@/camera/QualityGuidance';
import { SCAN_GUIDANCE } from '@/camera/GuideGeometry';

const adequate: CameraMeasurement = {
  rect: { x: 15, y: 25, width: 70, height: 50 },
  image: { width: 100, height: 100 },
  confidence: 0.9,
  noteCount: 1,
  blurAcceptable: true,
  brightnessAcceptable: true,
  glare: false,
  stable: true,
  partial: false,
};
describe('camera guidance never invents capture readiness', () => {
  it.each([
    'noteCount',
    'blurAcceptable',
    'brightnessAcceptable',
    'glare',
    'stable',
    'partial',
  ] as const)('unknown %s prevents READY', (key) => {
    expect(measuredCameraState({ ...adequate, [key]: null })).not.toBe('READY');
  });
  it('requires a real confident boundary and valid dimensions', () => {
    for (const update of [
      { rect: null },
      { confidence: 0.4 },
      { image: { width: 0, height: 100 } },
      { rect: { x: NaN, y: 25, width: 70, height: 50 } },
    ])
      expect(measuredCameraState({ ...adequate, ...update })).toBe('SEARCHING_FOR_NOTE');
  });
  it('reports READY only with every explicit prerequisite', () => {
    expect(measuredCameraState(adequate)).toBe('READY');
  });
  it('gives one highest-priority correction when multiple problems are measured', () => {
    expect(
      measuredCameraState({ ...adequate, noteCount: 2, brightnessAcceptable: false, glare: true }),
    ).toBe('MULTIPLE_NOTES');
    expect(measuredCameraState({ ...adequate, brightnessAcceptable: false, glare: true })).toBe(
      'POOR_LIGHT',
    );
    expect(measuredCameraState({ ...adequate, glare: true })).toBe('GLARE');
  });
  it.each([
    [{ x: 0, y: 25, width: 30, height: 50 }, 'NOTE_LEFT'],
    [{ x: 70, y: 25, width: 30, height: 50 }, 'NOTE_RIGHT'],
    [{ x: 25, y: 0, width: 50, height: 30 }, 'NOTE_HIGH'],
    [{ x: 25, y: 70, width: 50, height: 30 }, 'NOTE_LOW'],
    [{ x: 40, y: 40, width: 20, height: 20 }, 'NOTE_TOO_SMALL'],
    [{ x: 0, y: 0, width: 100, height: 100 }, 'NOTE_TOO_LARGE'],
  ] as const)('derives spatial correction from measured geometry %j', (rect, expected) => {
    expect(measuredCameraState({ ...adequate, rect })).toBe(expected);
  });
  it('measured partial visibility and instability produce actionable corrections', () => {
    expect(measuredCameraState({ ...adequate, partial: true })).toBe('NOTE_PARTIALLY_VISIBLE');
    expect(measuredCameraState({ ...adequate, stable: false })).toBe('NOTE_UNSTABLE');
    expect(measuredCameraState({ ...adequate, blurAcceptable: false })).toBe('NOTE_UNSTABLE');
  });
  it('camera and quality instructions require neither a visible guide nor a surface', () => {
    const copy = [
      ...Object.values(voiceStrings),
      ...Object.values(cameraVoiceCopy),
      ...Object.values(SCAN_GUIDANCE),
      qualityGuidance(['GUIDE_CLIPPED']),
      qualityGuidance([]),
    ].join(' ');
    expect(copy).not.toMatch(
      /inside (?:the )?(?:frame|rectangle|box)|within the frame|flat surface|center.*visually|green button/i,
    );
  });
});
describe('accessible result wording and private form failures', () => {
  it('REAL starts with denomination and omits technical confidence from result speech', () => {
    const text = securityVoiceMessage('VISUALLY_CONSISTENT', 500, { securityConfidence: 'HIGH' });
    expect(text).toMatch(/^500 rupees\./);
    expect(text).toBe('500 rupees. Real.');
    expect(text).not.toMatch(/confidence|TFLite|OCR|Gemini/i);
  });
  it('FAKE begins with warning and includes at most two actual supplied reasons', () => {
    const text = securityVoiceMessage('SUSPICIOUS', 500, {
      securityConfidence: 'HIGH',
      reasons: ['Layout mismatch', 'Missing printed feature', 'Third observation'],
    });
    expect(text).toMatch(/^Warning\. 500 rupees\./);
    expect(text).toContain('Layout mismatch');
    expect(text).toContain('Missing printed feature');
    expect(text).not.toContain('Third observation');
    expect(text).toContain('Fake.');
    expect(text).not.toContain('Confidence');
  });
  it('distinguishes unavailable analysis from unable-to-verify and preserves denomination', () => {
    const unavailable = securityVoiceMessage('ANALYSIS_UNAVAILABLE', 500);
    const unable = securityVoiceMessage('UNABLE_TO_VERIFY', 500);
    expect(unavailable).toMatch(/^500 rupees\./);
    expect(unavailable).toContain('currently unavailable');
    expect(unavailable).not.toMatch(/invalid|uncertain/i);
    expect(unable).toContain('could not verify');
    expect(unable).toContain('physical note again');
    expect(unable).not.toContain('currently unavailable');
  });
  it('keeps 2000 unsupported and no-note failure actionable', () => {
    expect(
      securityVoiceMessage('INVALID', null, { isInvalid: true, unsupported2000: true }),
    ).toContain('2000 rupees is not supported');
    expect(securityVoiceMessage('INVALID', null, { isInvalid: true })).toContain(
      'rear camera and try again',
    );
  });
  it('never treats recognition success in history as authenticity', () => {
    const text = historyLabel({
      id: '1',
      createdAt: '2026-10-03T10:00:00Z',
      denomination: '500',
      status: 'SUCCESS_BY_MULTI_EVIDENCE',
      confidenceLevel: 'HIGH',
      predictionMode: 'on-device',
    });
    expect(text).toContain('500 rupees');
    expect(text).toContain('high recognition confidence');
    expect(text).toContain('Scanned');
    expect(text).not.toMatch(/assessment: real|assessment: fake/i);
  });
  it('history distinguishes missing denomination, timestamp and demo data', () => {
    expect(
      historyLabel({
        id: '1',
        createdAt: 'invalid',
        denomination: null,
        status: 'NO_CURRENCY_DETECTED',
        confidenceLevel: null,
        predictionMode: 'mock',
      }),
    ).toContain(
      'Denomination unavailable. No supported currency note detected. Recognition confidence unavailable. Demonstration scan. Scanned at an unavailable time.',
    );
  });
  it('OTP failures are actionable and independent of server message text', () => {
    expect(
      authErrorMessage({ serverCode: 'OTP_EXPIRED', message: 'secret code 123456' }, 'Fallback'),
    ).toContain('expired. Request a new code');
    expect(authErrorMessage({ serverCode: 'OTP_INVALID' }, 'Fallback')).toContain(
      'incorrect or no longer active',
    );
    expect(authErrorMessage(new Error('private@example.com password123'), 'Try again.')).toBe(
      'Try again.',
    );
  });
});
