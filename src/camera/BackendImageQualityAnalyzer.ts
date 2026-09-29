import { apiRequest } from '@/api/client';
import type { ImageQualityResult } from '@/types/recognition';
import type { ImageQualityAnalyzer } from './ImageQualityAnalyzer';
export class BackendImageQualityAnalyzer implements ImageQualityAnalyzer { analyze(imageUri: string) { return apiRequest<ImageQualityResult>('/analysis/quality', { method: 'POST', body: JSON.stringify({ imageUri }) }); } }
