import prisma from '../config/db.js';
import { HttpError } from '../utils/httpError.js';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // Vercel rejects request bodies over 4.5 MB
const UPLOADS_PER_HOUR = 30; // Keeps one account from filling the database

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export const imageUrl = (id: string) => `/api/images/${id}`;

// Images are served from the app's own origin, so the stored type comes from the file's
// first bytes, never from the request header (no HTML or SVG passed off as an image)
export function detectImageType(data: Buffer): string | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg';
  }
  if (data.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  const head = data.subarray(0, 12).toString('latin1');
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export async function createImage(uploaderId: string, data: Buffer) {
  const mimeType = detectImageType(data);
  if (!mimeType) {
    throw new HttpError(415, 'Only JPEG, PNG, GIF and WebP images are supported');
  }

  const recentUploads = await prisma.image.count({
    where: { uploaderId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recentUploads >= UPLOADS_PER_HOUR) {
    throw new HttpError(429, 'Upload limit reached, try again in a bit');
  }

  const image = await prisma.image.create({
    data: { uploaderId, mimeType, size: data.length, data: new Uint8Array(data) },
    select: { id: true },
  });
  return { id: image.id, url: imageUrl(image.id) };
}

export function getImage(id: string) {
  return prisma.image.findUnique({
    where: { id },
    select: { mimeType: true, data: true },
  });
}

/*!
* @brief URL for an image post, after checking the image exists and was uploaded by the author
*/
export async function imageUrlForPost(imageId: string, authorId: string): Promise<string> {
  const image = await prisma.image.findUnique({
    where: { id: imageId },
    select: { uploaderId: true },
  });
  if (!image || image.uploaderId !== authorId) {
    throw new HttpError(400, 'Image not found, upload it again');
  }
  return imageUrl(imageId);
}
