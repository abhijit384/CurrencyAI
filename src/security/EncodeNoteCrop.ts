import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { NoteEvidence } from './SecurityTypes';
import type { ScanTransaction } from '@/scan/ScanLifecycle';
export const SECURITY_ANALYSIS_IMAGE = { maxDimension: 1280, compress: 0.9 } as const;
export interface NoteEncodingOptions {
  maxDimension: number;
  compress: number;
}
export async function encodeNoteCrop(
  note: NoteEvidence,
  onUpload?: (image: { uri: string; width: number; height: number }) => void,
  transaction?: ScanTransaction,
  options: NoteEncodingOptions = { maxDimension: 2000, compress: 0.9 },
) {
  const context = ImageManipulator.manipulate(note.uri);
  // Separate high-resolution upload copy, never the classifier's 224x224 input.
  if (Math.max(note.width, note.height) > options.maxDimension) {
    context.resize(
      note.width >= note.height
        ? { width: options.maxDimension }
        : { height: options.maxDimension },
    );
  }
  const image = await context.renderAsync();
  const imageWidth = image.width;
  const imageHeight = image.height;
  const encoded = await image.saveAsync({
    base64: true,
    compress: options.compress,
    format: SaveFormat.JPEG,
  });
  transaction?.own(encoded.uri);
  transaction?.check('image-encoding');
  if (!encoded.base64) throw new Error('NOTE_IMAGE_ENCODING_FAILED');
  onUpload?.({ uri: encoded.uri, width: imageWidth, height: imageHeight });
  const cleanBase64 = encoded.base64.replace(/^data:image\/[a-z]+;base64,/, '').replace(/\s+/g, '');
  return {
    imageBase64: cleanBase64,
    width: imageWidth,
    height: imageHeight,
    mimeType: 'image/jpeg' as const,
  };
}
