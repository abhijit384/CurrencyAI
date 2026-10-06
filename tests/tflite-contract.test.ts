import { describe, expect, it } from 'vitest';
import { MODEL_CLASSES } from '@/types/recognition';
import type { PreprocessedImageTensor } from '@/ml/CurrencyRecognitionModel';
import {
  assertInputTensor,
  MODEL_INPUT_FLOAT_COUNT,
  predictionFromOutput,
} from '@/ml/TFLiteModelContract';

function outputWithWinner(classIndex: number, confidence = 0.95) {
  const scores = new Float32Array(MODEL_CLASSES.length);
  scores.fill((1 - confidence) / (MODEL_CLASSES.length - 1));
  scores[classIndex] = confidence;
  return scores.buffer;
}

describe('TFLite model output contract', () => {
  it('uses the production class order verbatim', () => {
    expect(MODEL_CLASSES).toEqual([
      '10',
      '20',
      '50',
      '100',
      '200',
      '500',
      'UNSUPPORTED_2000',
      'OTHER_INVALID',
    ]);
  });

  it('preserves the exact class mapping', () => {
    MODEL_CLASSES.forEach((className, classIndex) => {
      expect(predictionFromOutput(outputWithWinner(classIndex), 'test')).toMatchObject({
        classIndex,
        className,
      });
    });
  });

  it('returns all eight unmodified scores and the winning softmax score', () => {
    const prediction = predictionFromOutput(outputWithWinner(4, 0.91), 'test');
    expect(prediction.scores).toHaveLength(8);
    expect(prediction.confidence).toBeCloseTo(0.91);
  });

  it('rejects an output vector whose length is not eight', () => {
    expect(() => predictionFromOutput(new Float32Array(7).buffer, 'test')).toThrow(
      'TFLITE_OUTPUT_TENSOR_INVALID',
    );
  });

  it('rejects malformed softmax values', () => {
    const scores = new Float32Array(8);
    scores.fill(0.5);
    expect(() => predictionFromOutput(scores.buffer, 'test')).toThrow(
      'TFLITE_OUTPUT_TENSOR_INVALID',
    );
  });

  it('does not fall back to a different class', () => {
    const prediction = predictionFromOutput(outputWithWinner(6, 0.99), 'test');
    expect(prediction.className).toBe('UNSUPPORTED_2000');
    expect(prediction.classIndex).toBe(6);
  });
});

describe('TFLite model input contract', () => {
  const tensor = (fill: number): PreprocessedImageTensor => ({
    data: new Float32Array(MODEL_INPUT_FLOAT_COUNT).fill(fill).buffer,
    shape: [1, 224, 224, 3],
    dtype: 'float32',
    channelOrder: 'RGB',
    valueRange: [0, 255],
  });

  it('accepts float32 RGB values without 0..1 normalization', () => {
    expect(() => assertInputTensor(tensor(255))).not.toThrow();
  });

  it('rejects out-of-range input values', () => {
    expect(() => assertInputTensor(tensor(256))).toThrow('TFLITE_INPUT_TENSOR_INVALID');
  });
});
