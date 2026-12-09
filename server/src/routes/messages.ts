import { Router } from 'express';
import {
  getMyUnreadCount,
  getThreadWithUser,
  listMyConversations,
  sendMessageToUser,
} from '../controllers/message.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import {
  sendMessageSchema,
  threadQuerySchema,
} from '../validations/message.validation.js';

// Mounted at `/api/messages` in `server/src/index.ts`. Every route needs a signed-in user.
const router = Router();
router.use(requireAuth);

router.get('/conversations', listMyConversations); // Inbox: newest activity first
router.get('/unread-count', getMyUnreadCount); // Navbar badge
router.get(
  '/with/:username',
  validateQuery(threadQuerySchema),
  getThreadWithUser
); // Read a thread (also marks it read); `?after=<id>` for polling, `?before=<id>` for history
router.post(
  '/with/:username',
  validateBody(sendMessageSchema),
  sendMessageToUser
); // Send; creates the conversation on first message

export default router;
