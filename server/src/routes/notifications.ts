import { Router } from 'express';
import {
  getMyUnreadNotificationCount,
  listMyNotifications,
  readAllNotifications,
  readNotification,
} from '../controllers/notification.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validateQuery } from '../middlewares/validate.middleware.js';
import { notificationsQuerySchema } from '../validations/notification.validation.js';

// Mounted at `/api/notifications` in `server/src/index.ts`. Every route needs a signed-in user.
const router = Router();
router.use(requireAuth);

router.get('/', validateQuery(notificationsQuerySchema), listMyNotifications); // Newest first, `?cursor=`
router.get('/unread-count', getMyUnreadNotificationCount); // Navbar bell
router.post('/read-all', readAllNotifications);
router.post('/:id/read', readNotification);

export default router;
