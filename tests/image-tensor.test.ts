import { describe, expect, it } from 'vitest';
import { rgbaToRgbFloat32 } from '@/ml/ImageTensor';

describe('image tensor packing', () => {
  it('removes alpha and produces 224x224 RGB float32 in the 0..255 range', () => {
    const rgba = new Uint8Array(224 * 224 * 4);
    for (let index = 0; index < rgba.length; index += 4) {
      rgba[index] = 0;
      rgba[index + 1] = 127;
      rgba[index + 2] = 255;
      rgba[index + 3] = 17;
    }

    const tensor = rgbaToRgbFloat32(rgba);
    const values = new Float32Array(tensor.data);
    expect(tensor).toMatchObject({
      shape: [1, 224, 224, 3],
      dtype: 'float32',
      channelOrder: 'RGB',
      valueRange: [0, 255],
    });
    expect(values).toHaveLength(224 * 224 * 3);
    expect(Array.from(values.slice(0, 6))).toEqual([0, 127, 255, 0, 127, 255]);
    expect(values.every((value) => value >= 0 && value <= 255)).toBe(true);
  });

  it('rejects malformed pixel buffers', () => {
    expect(() => rgbaToRgbFloat32(new Uint8Array(3))).toThrow('PREPROCESSING_RGBA_SIZE_INVALID');
  });
});
