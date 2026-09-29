import type { ModelPrediction } from '@/types/recognition';

export interface PreprocessedImageTensor { data: ArrayBuffer; width: 224; height: 224; channels: 3; normalization: '0_255'; }
export interface CurrencyRecognitionModel { initialize(): Promise<void>; predict(input: PreprocessedImageTensor): Promise<ModelPrediction>; dispose(): Promise<void>; }
