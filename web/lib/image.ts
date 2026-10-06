export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
export function validateImage(file: { size: number; type: string }) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error(
      'Use a JPEG, PNG or WebP photo. If your photo is HEIC, export it as JPEG first.',
    );
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Choose an image smaller than 12 MB.');
  if (file.size === 0) throw new Error('That image is empty. Choose another photo.');
}
export function analysisDimensions(width: number, height: number) {
  if (width < 224 || height < 224 || width * height > 40000000)
    throw new Error(
      'Choose a clear photo with both sides at least 224 pixels and under 40 megapixels.',
    );
  const scale = Math.min(1, 1280 / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
export async function prepareImage(file: File) {
  validateImage(file);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const dimensions = analysisDimensions(image.naturalWidth, image.naturalHeight);
    if (dimensions.width < 224 || dimensions.height < 224)
      throw new Error(
        'This image is too narrow. Photograph the whole note with a little space around it.',
      );
    const canvas = document.createElement('canvas');
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image preparation is unavailable. Try another browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.9);
    return { imageBase64: data.split(',')[1]!, ...dimensions, mimeType: 'image/jpeg' as const };
  } catch (error) {
    if (error instanceof Error && error.message.includes('image')) throw error;
    throw new Error('That photo could not be opened. Try a JPEG or PNG image.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
