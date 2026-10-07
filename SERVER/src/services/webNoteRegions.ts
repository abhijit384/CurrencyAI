import sharp from 'sharp';
import { noteRegions } from './noteRegions.js';
export async function webHasMultipleNotes(base64: string): Promise<boolean> {
  try {
    const { data, info } = await sharp(Buffer.from(base64, 'base64'), { limitInputPixels: 40000000 })
      .rotate().resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return noteRegions(data, info.width, info.height, info.channels).length > 1;
  } catch { return false; /* Existing image/schema boundary still validates analysis input. */ }
}
