export const MULTIPLE_NOTE_MESSAGE = 'Multiple currency notes detected. Please scan or upload one currency note at a time.';
export interface NoteRegion { x: number; y: number; width: number; height: number }
/** Conservative separated rectangular foreground regions on a plain background.
 * Unknown/patterned backgrounds and overlapping notes are NOT claimed as detected.
 * One image is examined independently; front/back captures are never counted together.
 */
export function noteRegions(pixels: ArrayLike<number>, width: number, height: number, channels = 4): NoteRegion[] {
  if (width < 16 || height < 16 || pixels.length !== width * height * channels) return [];
  const border: number[][] = [[], [], []];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (x > 1 && y > 1 && x < width - 2 && y < height - 2) continue;
    for (let c = 0; c < 3; c++) border[c]!.push(pixels[(y * width + x) * channels + c]!);
  }
  const bg = border.map(values => values.sort((a,b) => a-b)[Math.floor(values.length / 2)]!);
  const disagreement = border[0]!.filter((_, i) => border.some((v,c) => Math.abs(v[i]! - bg[c]!) > 28)).length / border[0]!.length;
  if (disagreement > .15) return [];
  const mask = new Uint8Array(width * height);
  for (let p = 0; p < mask.length; p++) {
    const distance = Math.sqrt(bg.reduce((sum,v,c) => sum + (pixels[p * channels + c]! - v) ** 2, 0));
    mask[p] = distance > 55 ? 1 : 0;
  }
  const regions: NoteRegion[] = [];
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p]) continue;
    const queue = [p]; mask[p] = 0;
    let minX = width, minY = height, maxX = 0, maxY = 0;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]!, x = at % width, y = Math.floor(at / width);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = x + dx!, ny = y + dy!, next = ny * width + nx;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && mask[next]) { mask[next] = 0; queue.push(next); }
      }
    }
    const w = maxX-minX+1, h = maxY-minY+1;
    const ratio = Math.max(w,h)/Math.min(w,h), area = w*h;
    if (ratio >= 1.45 && ratio <= 3.1 && area >= width*height*.025 && queue.length / area >= .7 && minX > 1 && minY > 1 && maxX < width-2 && maxY < height-2)
      regions.push({ x:minX, y:minY, width:w, height:h });
  }
  return regions;
}
