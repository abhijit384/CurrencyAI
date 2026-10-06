export interface Size {
  width: number;
  height: number;
}
export interface Rect extends Size {
  x: number;
  y: number;
}
export interface CaptureGeometry {
  preview: Size;
  guide: Rect;
  fit: 'cover' | 'contain';
  mirrored: boolean;
}
export const SCAN_GUIDANCE = {
  frame: 'Hold one note in front of the rear camera.',
  closer: 'Move closer.',
  farther: 'Move farther away.',
  left: 'Move left.',
  right: 'Move right.',
  up: 'Move up.',
  down: 'Move down.',
  steady: 'Hold steady.',
  detected: 'Note detected.',
  complete: 'Capture complete.',
} as const;

function validSize(size: Size) {
  if (![size.width, size.height].every((v) => Number.isFinite(v) && v > 0))
    throw new Error('INVALID_IMAGE_GEOMETRY');
}
export function banknoteGuide(preview: Size): Rect {
  validSize(preview);
  const width = Math.min(preview.width * 0.9, preview.height * 0.6 * 2.15);
  const height = width / 2.15;
  return { x: (preview.width - width) / 2, y: (preview.height - height) / 2, width, height };
}
/** Maps an upright preview into upright image pixels. Camera capture must normalize EXIF first.
 * Offsets invert the native centered FIT/FILL transform, not a screen-width ratio.
 * rotation describes a RAW image's clockwise display rotation; result is in RAW coordinates.
 */
export function mapGuideToImage(
  geometry: CaptureGeometry,
  raw: Size,
  rotation: 0 | 90 | 180 | 270 = 0,
) {
  validSize(raw);
  validSize(geometry.preview);
  validSize(geometry.guide);
  const { guide, preview } = geometry;
  if (![guide.x, guide.y].every(Number.isFinite)) throw new Error('INVALID_GUIDE');
  const upright =
    rotation === 90 || rotation === 270 ? { width: raw.height, height: raw.width } : raw;
  const scale = (geometry.fit === 'cover' ? Math.max : Math.min)(
    preview.width / upright.width,
    preview.height / upright.height,
  );
  const offsetX = (preview.width - upright.width * scale) / 2;
  const offsetY = (preview.height - upright.height * scale) / 2;
  const points = [
    [guide.x, guide.y],
    [guide.x + guide.width, guide.y],
    [guide.x, guide.y + guide.height],
    [guide.x + guide.width, guide.y + guide.height],
  ].map(([px = 0, py = 0]) => {
    let x = (px - offsetX) / scale;
    const y = (py - offsetY) / scale;
    if (geometry.mirrored) x = upright.width - x;
    switch (rotation) {
      case 90:
        return { x: y, y: raw.height - x };
      case 180:
        return { x: raw.width - x, y: raw.height - y };
      case 270:
        return { x: raw.width - y, y: x };
      default:
        return { x, y };
    }
  });
  const left = Math.min(...points.map((p) => p.x)),
    right = Math.max(...points.map((p) => p.x));
  const top = Math.min(...points.map((p) => p.y)),
    bottom = Math.max(...points.map((p) => p.y));
  const x = Math.max(0, Math.floor(left)),
    y = Math.max(0, Math.floor(top));
  const width = Math.min(raw.width, Math.ceil(right)) - x;
  const height = Math.min(raw.height, Math.ceil(bottom)) - y;
  if (width < 1 || height < 1) throw new Error('GUIDE_OUTSIDE_IMAGE');

  const guideW = right - left;
  const guideH = bottom - top;
  const outX = Math.max(0, -left) + Math.max(0, right - raw.width);
  const outY = Math.max(0, -top) + Math.max(0, bottom - raw.height);
  const clipped = outX > guideW * 0.1 || outY > guideH * 0.1;

  return {
    rect: { x, y, width, height },
    clipped,
    coverage: (width * height) / (raw.width * raw.height),
  };
}

/** Safely expands the guide ROI to capture banknotes held slightly outside or rotated relative to the guide. */
export function mapExpandedGuideToImage(
  geometry: CaptureGeometry,
  raw: Size,
  expansionX = 0.25,
  expansionY = 0.3,
  rotation: 0 | 90 | 180 | 270 = 0,
) {
  const baseMapping = mapGuideToImage(geometry, raw, rotation);
  const { rect } = baseMapping;
  const padX = Math.round(rect.width * (expansionX / 2));
  const padY = Math.round(rect.height * (expansionY / 2));

  const x = Math.max(0, rect.x - padX);
  const y = Math.max(0, rect.y - padY);
  const right = Math.min(raw.width, rect.x + rect.width + padX);
  const bottom = Math.min(raw.height, rect.y + rect.height + padY);

  const width = right - x;
  const height = bottom - y;

  return {
    rect: { x, y, width, height },
    clipped: false,
    coverage: (width * height) / (raw.width * raw.height),
  };
}
