export function qualityGuidance(reasons: string[]): string {
  if (reasons.includes('MORE_LIGHT_NEEDED')) return 'More light is needed. Please scan again.';
  if (reasons.includes('SEVERE_OVEREXPOSURE'))
    return 'Reduce glare or turn off the flash and scan again.';
  if (reasons.includes('GUIDE_CLIPPED'))
    return 'Keep more of the note visible. Move the note slightly farther away and scan again.';
  if (reasons.includes('CROP_TOO_SMALL')) return 'Move closer and scan again.';
  if (reasons.includes('NO_VISIBLE_DETAIL'))
    return 'Hold the phone steady, check focus and scan again.';
  return 'I cannot clearly see the note. Hold one note in front of the rear camera in good lighting, hold steady and scan again.';
}
