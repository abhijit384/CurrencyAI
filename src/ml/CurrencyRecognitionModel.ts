import type { ModelPrediction } from '@/types/recognition';

export interface PreprocessedImageTensor {
  data: ArrayBuffer;
  shape: readonly [1, 224, 224, 3];
  dtype: 'float32';
  channelOrder: 'RGB';
  valueRange: readonly [0, 255];
}

export interface CurrencyRecognitionModel {
  initialize(): Promise<void>;
  predict(input: PreprocessedImageTensor): Promise<ModelPrediction>;
  dispose(): Promise<void>;
}
