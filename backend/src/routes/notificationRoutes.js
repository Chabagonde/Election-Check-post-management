import { Router } from 'express';
import {
  createUserNotification,
  listMyNotifications,
  listUnreadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/notificationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  createNotificationSchema,
  listNotificationsSchema,
} from '../validators/reportAuditNotificationValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listNotificationsSchema), listMyNotifications);
router.get('/unread', listUnreadNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', validate({ params: idParamSchema }), markNotificationRead);
router.post(
  '/',
  authorize(ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(createNotificationSchema),
  createUserNotification
);

export default router;
