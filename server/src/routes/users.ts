import { Router } from 'express';
import {
  searchUsers,
  getUserProfile,
  getUserPosts,
  getUserComments,
  updateMyProfile,
} from '../controllers/user.controller.js';
import { requireAuth, optionalAuth } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import {
  updateProfileSchema,
  searchUsersQuerySchema,
  userCommentsQuerySchema,
} from '../validations/auth.validation.js';
import { userPostsQuerySchema } from '../validations/post.validation.js';

// Mounted at `/api/users` in `server/src/index.ts`
const router = Router();

// NOTE: Static routes (`/search`, `/me`) MUST be registered before the dynamic `/:username`
// parameter route, otherwise Express would treat `"search"` as a username lookup.
router.get('/search', validateQuery(searchUsersQuerySchema), searchUsers);
router.patch('/me', requireAuth, validateBody(updateProfileSchema), updateMyProfile);
router.get(
  '/:username/posts',
  optionalAuth,
  validateQuery(userPostsQuerySchema),
  getUserPosts
); // Cursor-paginated posts authored by `:username`
router.get(
  '/:username/comments',
  optionalAuth,
  validateQuery(userCommentsQuerySchema),
  getUserComments
); // Cursor-paginated comments authored by `:username`
router.get('/:username', optionalAuth, getUserProfile); // Public profile; `optionalAuth` sets `isOwnProfile`

export default router;
