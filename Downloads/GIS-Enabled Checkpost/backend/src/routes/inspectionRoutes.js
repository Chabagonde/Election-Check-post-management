import { Router } from 'express';
import {
  createInspection,
  getInspectionById,
  listInspections,
  updateInspection,
} from '../controllers/inspectionController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  createInspectionSchema,
  listInspectionsSchema,
  updateInspectionSchema,
} from '../validators/inspectionValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listInspectionsSchema), listInspections);
router.post(
  '/',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  validate(createInspectionSchema),
  createInspection
);
router.get('/:id', validate({ params: idParamSchema }), getInspectionById);
router.patch(
  '/:id',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(updateInspectionSchema),
  updateInspection
);

export default router;
