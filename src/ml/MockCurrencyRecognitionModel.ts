import type { CurrencyRecognitionModel, PreprocessedImageTensor } from './CurrencyRecognitionModel';
export class MockCurrencyRecognitionModel implements CurrencyRecognitionModel {
  async initialize() {} async predict(_input: PreprocessedImageTensor) { return { className: '100' as const, probability: 0.91, modelVersion: 'demo-only' }; } async dispose() {}
}
