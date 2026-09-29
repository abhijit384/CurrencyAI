import { apiRequest } from '@/api/client';
import type { OCRResult } from '@/types/recognition';
import type { OCRService } from './OCRService';
export class BackendOCRService implements OCRService { recognize(imageUri: string) { return apiRequest<OCRResult>('/analysis/ocr', { method: 'POST', body: JSON.stringify({ imageUri }) }); } }
