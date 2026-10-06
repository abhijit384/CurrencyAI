import { MODEL_CLASSES, type ModelPrediction } from '@/types/recognition';
import type { PreprocessedImageTensor } from './CurrencyRecognitionModel';

export const MODEL_INPUT_SHAPE = [1, 224, 224, 3] as const;
export const MODEL_OUTPUT_SHAPE = [1, 8] as const;
export const MODEL_INPUT_FLOAT_COUNT = 224 * 224 * 3;

export function assertInputTensor(input: PreprocessedImageTensor) {
  if (
    input.dtype !== 'float32' ||
    input.channelOrder !== 'RGB' ||
    input.shape.join('|') !== MODEL_INPUT_SHAPE.join('|') ||
    input.valueRange.join('|') !== '0|255' ||
    input.data.byteLength !== MODEL_INPUT_FLOAT_COUNT * Float32Array.BYTES_PER_ELEMENT
  )
    throw new Error('TFLITE_INPUT_TENSOR_INVALID');

  const values = new Float32Array(input.data);
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 255))
    throw new Error('TFLITE_INPUT_TENSOR_INVALID');
}

export function predictionFromOutput(output: ArrayBuffer, modelVersion: string): ModelPrediction {
  if (output.byteLength !== MODEL_CLASSES.length * Float32Array.BYTES_PER_ELEMENT)
    throw new Error('TFLITE_OUTPUT_TENSOR_INVALID');

  const scores = Array.from(new Float32Array(output));
  const scoreSum = scores.reduce((sum, score) => sum + score, 0);
  if (
    scores.length !== MODEL_CLASSES.length ||
    scores.some((score) => !Number.isFinite(score) || score < 0 || score > 1) ||
    Math.abs(scoreSum - 1) > 0.01
  )
    throw new Error('TFLITE_OUTPUT_TENSOR_INVALID');

  let classIndex = 0;
  for (let index = 1; index < scores.length; index += 1) {
    if (
      (scores[index] ?? Number.NEGATIVE_INFINITY) > (scores[classIndex] ?? Number.NEGATIVE_INFINITY)
    )
      classIndex = index;
  }
  const className = MODEL_CLASSES[classIndex];
  const confidence = scores[classIndex];
  if (className === undefined || confidence === undefined)
    throw new Error('TFLITE_OUTPUT_TENSOR_INVALID');

  return { classIndex, className, confidence, scores, modelVersion };
}
