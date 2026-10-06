import type { Rect, Size } from '@/camera/GuideGeometry';
export type CameraVoiceState =
  | 'SEARCHING_FOR_NOTE'
  | 'NOTE_PARTIALLY_VISIBLE'
  | 'NOTE_TOO_SMALL'
  | 'NOTE_TOO_LARGE'
  | 'NOTE_LEFT'
  | 'NOTE_RIGHT'
  | 'NOTE_HIGH'
  | 'NOTE_LOW'
  | 'NOTE_UNSTABLE'
  | 'POOR_LIGHT'
  | 'GLARE'
  | 'MULTIPLE_NOTES'
  | 'READY'
  | 'COUNTDOWN'
  | 'CAPTURING'
  | 'PROCESSING';
export interface CameraMeasurement {
  rect: Rect | null;
  image: Size;
  confidence: number;
  noteCount: number | null;
  blurAcceptable: boolean | null;
  brightnessAcceptable: boolean | null;
  glare: boolean | null;
  stable: boolean | null;
  partial: boolean | null;
}
export const cameraVoiceCopy: Record<CameraVoiceState, string> = {
  SEARCHING_FOR_NOTE: 'Hold one note in front of the rear camera and move it slowly.',
  NOTE_PARTIALLY_VISIBLE:
    'Keep more of the note visible. Move your fingers away from the printed parts.',
  NOTE_TOO_SMALL: 'Move the note slightly closer.',
  NOTE_TOO_LARGE: 'Move the note farther away.',
  NOTE_LEFT: 'Move the note slightly right.',
  NOTE_RIGHT: 'Move the note slightly left.',
  NOTE_HIGH: 'Move the note lower.',
  NOTE_LOW: 'Move the note higher.',
  NOTE_UNSTABLE: 'Hold the note and phone steady.',
  POOR_LIGHT: 'More light is needed.',
  GLARE: 'Reduce glare. Try turning the flash off.',
  MULTIPLE_NOTES: 'Hold only one note in front of the camera.',
  READY: 'Good. Hold steady.',
  COUNTDOWN: 'Capture countdown started. Hold steady.',
  CAPTURING: 'Capturing the note. Hold steady.',
  PROCESSING: 'Captured. Analyzing the note.',
};
/** The existing camera has no live measurement feed. Unknown quality must NEVER imply READY. */
export function measuredCameraState(m: CameraMeasurement): CameraVoiceState {
  if (m.noteCount !== null && m.noteCount > 1) return 'MULTIPLE_NOTES';
  if (m.brightnessAcceptable === false) return 'POOR_LIGHT';
  if (m.glare === true) return 'GLARE';
  if (![m.image.width, m.image.height].every((value) => Number.isFinite(value) && value > 0))
    return 'SEARCHING_FOR_NOTE';
  if (
    !m.rect ||
    ![m.rect.x, m.rect.y, m.rect.width, m.rect.height].every(Number.isFinite) ||
    m.rect.width <= 0 ||
    m.rect.height <= 0 ||
    m.rect.x < 0 ||
    m.rect.y < 0 ||
    m.rect.x + m.rect.width > m.image.width ||
    m.rect.y + m.rect.height > m.image.height ||
    !Number.isFinite(m.confidence) ||
    m.confidence < 0.7 ||
    m.noteCount === 0
  )
    return 'SEARCHING_FOR_NOTE';
  if (m.partial === true) return 'NOTE_PARTIALLY_VISIBLE';
  const coverage = (m.rect.width * m.rect.height) / (m.image.width * m.image.height);
  if (!Number.isFinite(coverage) || coverage <= 0) return 'SEARCHING_FOR_NOTE';
  if (coverage < 0.12) return 'NOTE_TOO_SMALL';
  if (coverage > 0.85) return 'NOTE_TOO_LARGE';
  const x = (m.rect.x + m.rect.width / 2) / m.image.width;
  const y = (m.rect.y + m.rect.height / 2) / m.image.height;
  if (x < 0.35) return 'NOTE_LEFT';
  if (x > 0.65) return 'NOTE_RIGHT';
  if (y < 0.35) return 'NOTE_HIGH';
  if (y > 0.65) return 'NOTE_LOW';
  if (m.stable === false || m.blurAcceptable === false) return 'NOTE_UNSTABLE';
  return m.noteCount === 1 &&
    m.stable === true &&
    m.blurAcceptable === true &&
    m.brightnessAcceptable === true &&
    m.glare === false &&
    m.partial === false
    ? 'READY'
    : 'SEARCHING_FOR_NOTE';
}
