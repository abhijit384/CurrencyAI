import { apiRequest } from '@/api/client';
import type { ModelPrediction } from '@/types/recognition';
import type { CurrencyRecognitionModel, PreprocessedImageTensor } from './CurrencyRecognitionModel';
export class BackendCurrencyRecognitionModel implements CurrencyRecognitionModel {
  async initialize() { await apiRequest('/health'); }
  predict(_input: PreprocessedImageTensor) { return apiRequest<ModelPrediction>('/recognition/predict', { method: 'POST', body: JSON.stringify({ error: 'Binary tensor upload is not enabled; use /analysis/image.' }) }); }
  async dispose() {}
}
