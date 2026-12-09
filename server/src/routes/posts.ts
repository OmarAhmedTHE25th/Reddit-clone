import { Router } from 'express';
import {
  deletePostById,
  editPost,
  getPostById,
  getSavedPosts,
  removePostById,
  savePostById,
  unsavePostById,
  searchPostsByQuery,
  voteOnPost,
} from '../controllers/post.controller.js';
import {
  createPostComment,
  listPostComments,
} from '../controllers/comment.controller.js';
import { requireAuth, optionalAuth } from '../middlewares/auth.middleware.js';
import { validateBody, validateQuery } from '../middlewares/validate.middleware.js';
import {
  savedPostsQuerySchema,
  searchPostsQuerySchema,
  updatePostSchema,
  voteSchema,
} from '../validations/post.validation.js';
import {
  createCommentSchema,
  listCommentsQuerySchema,
} from '../validations/comment.validation.js';

const router = Router();

router.get(
  '/search',
  optionalAuth,
  validateQuery(searchPostsQuerySchema),
  searchPostsByQuery
);
// Static `/saved` must come before `/:id` so "saved" isn't read as a post id.
router.get(
  '/saved',
  requireAuth,
  validateQuery(savedPostsQuerySchema),
  getSavedPosts
);
router.get('/:id', optionalAuth, getPostById);
router.patch('/:id', requireAuth, validateBody(updatePostSchema), editPost);
router.delete('/:id', requireAuth, deletePostById);
router.post('/:id/remove', requireAuth, removePostById);
router.put('/:id/save', requireAuth, savePostById);
router.delete('/:id/save', requireAuth, unsavePostById);
router.put('/:id/vote', requireAuth, validateBody(voteSchema), voteOnPost);
router.get(
  '/:id/comments',
  optionalAuth,
  validateQuery(listCommentsQuerySchema),
  listPostComments
);
router.post(
  '/:id/comments',
  requireAuth,
  validateBody(createCommentSchema),
  createPostComment
);

export default router;
