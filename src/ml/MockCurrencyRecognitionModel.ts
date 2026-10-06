import type { CurrencyRecognitionModel, PreprocessedImageTensor } from './CurrencyRecognitionModel';
export class MockCurrencyRecognitionModel implements CurrencyRecognitionModel {
  async initialize() {}
  async predict(_input: PreprocessedImageTensor) {
    return {
      classIndex: 3,
      className: '100' as const,
      confidence: 0.91,
      scores: [0, 0, 0, 0.91, 0.03, 0.02, 0.02, 0.02],
      modelVersion: 'demo-only',
    };
  }
  async dispose() {}
}
