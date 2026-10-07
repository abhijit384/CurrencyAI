import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { hasOverlappingNoteOutline, noteRegions } from '../../SERVER/src/services/noteRegions';
import type { ScanTransaction } from '@/scan/ScanLifecycle';
export async function hasMultipleNotes(
  uri: string,
  width: number,
  height: number,
  transaction?: ScanTransaction,
) {
  try {
    const scale = Math.min(1, 320 / Math.max(width, height));
    const rendered = await ImageManipulator.manipulate(uri)
      .resize({
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
      })
      .renderAsync();
    const encoded = await rendered.saveAsync({ base64: true, format: SaveFormat.PNG });
    transaction?.own(encoded.uri);
    if (!encoded.base64) return false;
    const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(encoded.base64));
    if (!image) return false;
    const w = image.width(),
      h = image.height();
    const pixels = image.readPixels(0, 0, {
      width: w,
      height: h,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Opaque,
    });
    image.dispose();
    return (
      pixels instanceof Uint8Array &&
      (noteRegions(pixels, w, h).length > 1 || hasOverlappingNoteOutline(pixels, w, h))
    );
  } catch {
    return false;
  }
}
