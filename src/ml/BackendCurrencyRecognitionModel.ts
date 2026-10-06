import { apiRequest } from '@/api/client';
import type { ModelPrediction } from '@/types/recognition';
import type { CurrencyRecognitionModel, PreprocessedImageTensor } from './CurrencyRecognitionModel';
export class BackendCurrencyRecognitionModel implements CurrencyRecognitionModel {
  async initialize() { await apiRequest('/health'); }
  async predict(_input: PreprocessedImageTensor): Promise<ModelPrediction> { throw new Error('BACKEND_IMAGE_ENDPOINT_REQUIRED'); }
  async dispose() {}
}
