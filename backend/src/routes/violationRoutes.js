import { Router } from 'express';
import {
  createViolation,
  getViolationById,
  listViolations,
  updateViolation,
} from '../controllers/violationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  createViolationSchema,
  listViolationsSchema,
  updateViolationSchema,
} from '../validators/violationIncidentValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listViolationsSchema), listViolations);
router.post(
  '/',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  validate(createViolationSchema),
  createViolation
);
router.get('/:id', validate({ params: idParamSchema }), getViolationById);
router.patch(
  '/:id',
  authorize(ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(updateViolationSchema),
  updateViolation
);

export default router;
