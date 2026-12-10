import axios from 'axios';
import api from './axios';
import { MAX_UPLOAD_BYTES, prepareImage } from '../utils/image';

export interface UploadedImage {
  id: string;
  url: string; // `/api/images/<id>`, relative so it works on every deployment
}

/*!
* @brief Shrink and upload an image for an image post. Pass the returned `id` to `createPost`.
* Throws an `Error` with a message that can be shown to the user.
*/
export async function uploadImage(file: File): Promise<UploadedImage> {
  const image = await prepareImage(file);
  if (image.size > MAX_UPLOAD_BYTES) throw new Error('Images must be 4 MB or smaller.');

  try {
    // Raw file as the body; overrides the client's default JSON content type
    const response = await api.post<{ image: UploadedImage }>('/images', image, {
      headers: { 'Content-Type': image.type },
    });
    return response.data.image;
  } catch (error) {
    // Show the server's reason for rejections (too big, wrong type, limit reached), not for 500s
    const response = axios.isAxiosError<{ error?: string }>(error) ? error.response : undefined;
    const message = response && response.status < 500 ? response.data?.error : undefined;
    throw new Error(message ?? 'Could not upload the image. Try again.');
  }
}

// Only images uploaded here are shown inline; anything else keeps the existing rendering
export function uploadedImageUrl(post: { type: string; url: string | null }): string | null {
  return post.type === 'IMAGE' && post.url?.startsWith('/api/images/') ? post.url : null;
}
