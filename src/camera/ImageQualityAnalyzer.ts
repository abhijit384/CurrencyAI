import type { ImageQualityResult } from '@/types/recognition';
export interface ImageQualityAnalyzer { analyze(imageUri: string): Promise<ImageQualityResult>; }
export const unknownAcceptableQuality = (): ImageQualityResult => ({ acceptable: true, blurScore: null, brightness: 'unknown', contrast: 'unknown', glareDetected: false, noteCoverage: null, perspectiveAcceptable: null, multipleNotesLikely: false, reasonCodes: ['QUALITY_BACKEND_NOT_RUN'] });
