import { Request, Response, NextFunction } from 'express';
import { createImage, getImage } from '../services/image.service.js';
import { HttpError } from '../utils/httpError.js';

export async function uploadImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // `express.raw` only fills `req.body` for the accepted image content types
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new HttpError(415, 'Send a JPEG, PNG, GIF or WebP file as the request body');
    }
    const image = await createImage(req.user!.id, req.body);
    res.status(201).json({ image });
  } catch (error) {
    next(error);
  }
}

export async function serveImage(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const image = await getImage(req.params.id);
    if (!image) throw new HttpError(404, 'Image not found');

    res.set({
      'Content-Type': image.mimeType,
      // Uploads never change, so browsers and Vercel's CDN can keep them
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    // Prisma returns `Bytes` as a Uint8Array, and Express 4 only sends Buffers as binary
    res.send(Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength));
  } catch (error) {
    next(error);
  }
}
