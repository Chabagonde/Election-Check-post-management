import { Router } from 'express';
import {
  createUser,
  getUserById,
  listUsers,
  updateUser,
  updateUserStatus,
} from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
} from '../validators/userValidator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(ROLES.SENIOR_ADMIN, ROLES.DISTRICT_OFFICER),
  validate(listUsersQuerySchema),
  listUsers
);
router.get(
  '/:id',
  authorize(ROLES.SENIOR_ADMIN, ROLES.DISTRICT_OFFICER),
  validate({ params: idParamSchema }),
  getUserById
);
router.post(
  '/',
  authorize(ROLES.SENIOR_ADMIN),
  validate(createUserSchema),
  createUser
);
router.patch(
  '/:id',
  authorize(ROLES.SENIOR_ADMIN),
  validate(updateUserSchema),
  updateUser
);
router.patch(
  '/:id/status',
  authorize(ROLES.SENIOR_ADMIN),
  validate(updateUserStatusSchema),
  updateUserStatus
);

export default router;
