import { Router } from 'express';
import {
  deleteCommentById,
  editComment,
  removeCommentById,
  voteOnComment,
} from '../controllers/comment.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { updateCommentSchema } from '../validations/comment.validation.js';
import { voteSchema } from '../validations/post.validation.js';

// Routes on an existing comment. Listing and creating live under
// /api/posts/:id/comments because they are scoped to a post.
const router = Router();

router.patch('/:id', requireAuth, validateBody(updateCommentSchema), editComment);
router.delete('/:id', requireAuth, deleteCommentById);
router.post('/:id/remove', requireAuth, removeCommentById);
router.put('/:id/vote', requireAuth, validateBody(voteSchema), voteOnComment);

export default router;
