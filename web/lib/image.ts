export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
export const UPLOAD_ACCEPT = '.jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf';
export function validateImage(file: { size: number; type: string; name?: string }) {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Choose a file smaller than 12 MB.');
  if (!file.size) throw new Error('That file is empty. Choose another image or PDF.');
  const ext = file.name?.split('.').pop()?.toLowerCase();
  if (!['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'].includes(file.type) && !['jpg','jpeg','png','webp','heic','heif','pdf'].includes(ext ?? ''))
    throw new Error('Unsupported image format. Choose JPEG, PNG, WebP, HEIC, HEIF or a one-page PDF.');
}
export function sniffInput(bytes: Uint8Array): 'jpeg' | 'png' | 'webp' | 'heic' | 'pdf' {
  const text = new TextDecoder('ascii').decode(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 8 && bytes.slice(0,8).every((b,i) => b === [137,80,78,71,13,10,26,10][i])) return 'png';
  if (text.startsWith('RIFF') && text.slice(8,12) === 'WEBP') return 'webp';
  if (text.startsWith('%PDF-')) return 'pdf';
  if (text.slice(4,8) === 'ftyp' && /heic|heix|hevc|hevx|mif1|msf1/.test(text.slice(8,40))) return 'heic';
  throw new Error('Unsupported image format or invalid document contents.');
}
export function analysisDimensions(width: number, height: number) {
  if (width < 224 || height < 224 || width * height > 40000000) throw new Error('Choose a clear image with both sides at least 224 pixels and under 40 megapixels.');
  const scale = Math.min(1,1280/Math.max(width,height));
  return { width: Math.round(width*scale), height: Math.round(height*scale) };
}
export function validatePdfPages(count: number) {
  if (count !== 1) throw new Error('Please upload one currency note at a time. Choose a single-page PDF; pages are never silently discarded.');
}
async function pdfImage(file: File): Promise<Blob> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true, maxImageSize:40000000 });
  try {
    const pdf = await task.promise;
    validatePdfPages(pdf.numPages);
    const page = await pdf.getPage(1), natural = page.getViewport({ scale: 1 });
    if (natural.width <= 0 || natural.height <= 0 || natural.width * natural.height > 40000000) throw new Error('This PDF page is too large or invalid.');
    const viewport = page.getViewport({ scale: Math.min(2,2048/Math.max(natural.width,natural.height)) });
    const canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('The PDF could not be rendered.');
    return blob;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Please upload')) throw error;
    throw new Error('This PDF could not be opened. Use an unlocked single-page PDF.');
  } finally { await task.destroy(); }
}
export async function prepareImage(file: File) {
  validateImage(file);
  const kind = sniffInput(new Uint8Array(await file.slice(0,64).arrayBuffer()));
  let source: Blob = new Blob([file], { type: kind === 'jpeg' ? 'image/jpeg' : kind === 'png' ? 'image/png' : 'image/webp' });
  if (kind === 'pdf') source = await pdfImage(file);
  if (kind === 'heic') {
    try {
      const { default: convert } = await import('heic2any');
      const converted = await convert({ blob:file, toType:'image/jpeg',quality:.95 });
      if (Array.isArray(converted)) {
        if (converted.length !== 1) throw new Error('MULTIPLE_IMAGES');
        source = converted[0]!;
      } else source = converted;
    } catch { throw new Error('This HEIC/HEIF image could not be converted. Try selecting the original photo from your gallery.'); }
  }
  const url = URL.createObjectURL(source);
  try {
    const image = new Image(); image.src = url; await image.decode();
    const dimensions = analysisDimensions(image.naturalWidth,image.naturalHeight);
    if (dimensions.width < 224 || dimensions.height < 224) throw new Error('This image is too narrow. Photograph the whole note with a little space around it.');
    const canvas = document.createElement('canvas'); canvas.width = dimensions.width; canvas.height = dimensions.height;
    const context = canvas.getContext('2d'); if (!context) throw new Error('Image preparation is unavailable. Try another browser.');
    context.fillStyle = '#ffffff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(image,0,0,canvas.width,canvas.height);
    const encoded = await new Promise<string>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('Image preparation is unavailable. Try another browser.'));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Image preparation is unavailable. Try another browser.'));
        reader.onload = () => {
          const value = typeof reader.result === 'string' ? reader.result.split(',')[1] : undefined;
          if (value) resolve(value);
          else reject(new Error('Image preparation is unavailable. Try another browser.'));
        };
        reader.readAsDataURL(blob);
      },'image/jpeg',.86);
    });
    return { imageBase64:encoded, ...dimensions,mimeType:'image/jpeg' as const };
  } finally { URL.revokeObjectURL(url); }
}
