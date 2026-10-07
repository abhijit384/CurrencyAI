export const MULTIPLE_NOTE_MESSAGE =
  'Multiple currency notes detected. Please scan or upload one currency note at a time.';
export interface NoteRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Detects a merged, stepped banknote silhouette that connected-component counting cannot split. */
export function hasOverlappingNoteOutline(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  channels = 4,
): boolean {
  if (width < 32 || height < 32 || pixels.length !== width * height * channels) return false;
  const border: number[][] = [[], [], []];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (x > 1 && y > 1 && x < width - 2 && y < height - 2) continue;
      for (let c = 0; c < 3; c++) border[c]!.push(pixels[(y * width + x) * channels + c]!);
    }
  const bg = border.map((values) => {
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)]!;
  });
  const left = new Int32Array(height).fill(width);
  const right = new Int32Array(height).fill(-1);
  const active = new Int32Array(height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * channels;
      const distance = Math.sqrt(
        (pixels[p]! - bg[0]!) ** 2 +
          (pixels[p + 1]! - bg[1]!) ** 2 +
          (pixels[p + 2]! - bg[2]!) ** 2,
      );
      if (distance > 55) {
        left[y] = Math.min(left[y]!, x);
        right[y] = Math.max(right[y]!, x);
        active[y] = active[y]! + 1;
      }
    }

  const rowThreshold = Math.max(12, Math.round(width * 0.12));
  let start = -1;
  let bestStart = -1;
  let bestEnd = -1;
  for (let y = 0; y <= height; y++) {
    if (y < height && active[y]! >= rowThreshold) {
      if (start < 0) start = y;
    } else if (start >= 0) {
      if (bestStart < 0 || y - start > bestEnd - bestStart) {
        bestStart = start;
        bestEnd = y;
      }
      start = -1;
    }
  }
  if (bestStart < 0 || bestEnd - bestStart < height * 0.12) return false;
  let minX = width;
  let maxX = -1;
  for (let y = bestStart; y < bestEnd; y++) {
    minX = Math.min(minX, left[y]!);
    maxX = Math.max(maxX, right[y]!);
  }
  const boxWidth = maxX - minX + 1;
  const boxHeight = bestEnd - bestStart;
  const aspect = boxWidth / boxHeight;
  if (boxWidth * boxHeight < width * height * 0.04 || aspect < 1.3 || aspect > 3.4) return false;

  const edgeThreshold = Math.max(6, Math.round(boxWidth * 0.055));
  let steppedEdges = 0;
  for (let y = bestStart + 2; y < bestEnd - 2; y++) {
    const median = (values: Int32Array, row: number) =>
      [values[row - 1]!, values[row]!, values[row + 1]!].sort((a, b) => a - b)[1]!;
    const leftJump = Math.abs(median(left, y) - median(left, y - 1));
    const rightJump = Math.abs(median(right, y) - median(right, y - 1));
    if (leftJump >= edgeThreshold) steppedEdges++;
    if (rightJump >= edgeThreshold) steppedEdges++;
  }
  return steppedEdges >= 2;
}

/** Conservative separated rectangular foreground regions on a plain background.
 * Unknown/patterned backgrounds and overlapping notes are NOT claimed as detected.
 * One image is examined independently; front/back captures are never counted together.
 */
export function noteRegions(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  channels = 4,
): NoteRegion[] {
  if (width < 16 || height < 16 || pixels.length !== width * height * channels) return [];
  const border: number[][] = [[], [], []];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (x > 1 && y > 1 && x < width - 2 && y < height - 2) continue;
      for (let c = 0; c < 3; c++) border[c]!.push(pixels[(y * width + x) * channels + c]!);
    }
  const bg = border.map((values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!);
  const disagreement =
    border[0]!.filter((_, i) => border.some((v, c) => Math.abs(v[i]! - bg[c]!) > 28)).length /
    border[0]!.length;
  if (disagreement > 0.15) return [];
  if (hasOverlappingNoteOutline(pixels, width, height, channels)) return [];
  const mask = new Uint8Array(width * height);
  for (let p = 0; p < mask.length; p++) {
    const distance = Math.sqrt(
      bg.reduce((sum, v, c) => sum + (pixels[p * channels + c]! - v) ** 2, 0),
    );
    mask[p] = distance > 55 ? 1 : 0;
  }
  const regions: NoteRegion[] = [];
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p]) continue;
    const queue = [p];
    mask[p] = 0;
    let minX = width,
      minY = height,
      maxX = 0,
      maxY = 0;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]!,
        x = at % width,
        y = Math.floor(at / width);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx!,
          ny = y + dy!,
          next = ny * width + nx;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && mask[next]) {
          mask[next] = 0;
          queue.push(next);
        }
      }
    }
    const w = maxX - minX + 1,
      h = maxY - minY + 1;
    const ratio = Math.max(w, h) / Math.min(w, h),
      area = w * h;
    if (
      ratio >= 1.45 &&
      ratio <= 3.1 &&
      area >= width * height * 0.025 &&
      queue.length / area >= 0.7 &&
      minX > 1 &&
      minY > 1 &&
      maxX < width - 2 &&
      maxY < height - 2
    )
      regions.push({ x: minX, y: minY, width: w, height: h });
  }
  return regions;
}
