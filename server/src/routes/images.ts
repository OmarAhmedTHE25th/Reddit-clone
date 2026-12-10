import express, { Router, Request, Response, NextFunction } from 'express';
import { serveImage, uploadImage } from '../controllers/image.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from '../services/image.service.js';
import { HttpError } from '../utils/httpError.js';

const router = Router();

// The file is the raw request body (no multipart), with its image type as the Content-Type
const parseImage = express.raw({ type: IMAGE_TYPES, limit: MAX_IMAGE_BYTES });

function readImageBody(req: Request, res: Response, next: NextFunction): void {
  parseImage(req, res, (err?: unknown) => {
    if ((err as { type?: string } | undefined)?.type === 'entity.too.large') {
      next(new HttpError(413, 'Images must be 4 MB or smaller'));
      return;
    }
    next(err);
  });
}

// Auth runs first so anonymous uploads are refused before the body is read
router.post('/', requireAuth, readImageBody, uploadImage);
// Public: <img> tags can't send the Authorization header
router.get('/:id', serveImage);

export default router;
