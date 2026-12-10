export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Same limit as the server
const MAX_DIMENSION = 1600;

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/*!
* @brief Shrink a picked image to at most 1600px on its longest side and re-encode it as WebP
* (JPEG where the browser can't encode WebP). Re-encoding also drops EXIF data such as GPS location.
* GIFs are sent as they are so animations keep working.
*/
export async function prepareImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode().catch(() => {
      throw new Error('Could not read this image. Try a different file.');
    });

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process this image.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const webp = await toBlob(canvas, 'image/webp', 0.85);
    // Safari can't encode WebP and quietly returns a PNG instead, so use JPEG there
    if (webp?.type === 'image/webp') return webp;

    // JPEG has no transparency: put a white background behind transparent PNGs
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const jpeg = await toBlob(canvas, 'image/jpeg', 0.85);
    if (!jpeg) throw new Error('Could not process this image.');
    return jpeg;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
