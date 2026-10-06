import type { PreprocessedImageTensor } from './CurrencyRecognitionModel';
import { MODEL_INPUT_FLOAT_COUNT, MODEL_INPUT_SHAPE } from './TFLiteModelContract';

export const MODEL_IMAGE_WIDTH = 224;
export const MODEL_IMAGE_HEIGHT = 224;
const RGBA_CHANNELS = 4;

export function rgbaToRgbFloat32(rgba: Uint8Array): PreprocessedImageTensor {
  if (rgba.length !== MODEL_IMAGE_WIDTH * MODEL_IMAGE_HEIGHT * RGBA_CHANNELS)
    throw new Error('PREPROCESSING_RGBA_SIZE_INVALID');

  const rgb = new Float32Array(MODEL_INPUT_FLOAT_COUNT);
  let outputIndex = 0;
  for (let inputIndex = 0; inputIndex < rgba.length; inputIndex += RGBA_CHANNELS) {
    rgb[outputIndex] = rgba[inputIndex] ?? 0;
    rgb[outputIndex + 1] = rgba[inputIndex + 1] ?? 0;
    rgb[outputIndex + 2] = rgba[inputIndex + 2] ?? 0;
    outputIndex += 3;
  }

  return {
    data: rgb.buffer,
    shape: MODEL_INPUT_SHAPE,
    dtype: 'float32',
    channelOrder: 'RGB',
    valueRange: [0, 255],
  };
}
