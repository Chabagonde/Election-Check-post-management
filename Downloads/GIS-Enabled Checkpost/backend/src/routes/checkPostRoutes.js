import { Router } from 'express';
import {
  assignOfficer,
  createCheckPost,
  createDistrict,
  getAssignedOfficers,
  getCheckPostById,
  listCheckPosts,
  listDistricts,
  removeOfficerAssignment,
  updateCheckPost,
  updateCheckPostStatus,
} from '../controllers/checkPostController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import {
  assignOfficerSchema,
  createCheckPostSchema,
  createDistrictSchema,
  listCheckPostsSchema,
  removeOfficerAssignmentSchema,
  updateCheckPostSchema,
  updateCheckPostStatusSchema,
} from '../validators/checkPostValidator.js';
import { idParamSchema } from '../validators/commonValidator.js';

const router = Router();

router.use(authenticate);

// Districts sub-routes
router.get('/districts', listDistricts);
router.post(
  '/districts',
  authorize(ROLES.SENIOR_ADMIN),
  validate(createDistrictSchema),
  createDistrict
);

// Check post CRUD & status
router.get('/', validate(listCheckPostsSchema), listCheckPosts);
router.post(
  '/',
  authorize(ROLES.SENIOR_ADMIN, ROLES.DISTRICT_OFFICER),
  validate(createCheckPostSchema),
  createCheckPost
);
router.get('/:id', validate({ params: idParamSchema }), getCheckPostById);
router.patch(
  '/:id',
  authorize(ROLES.SENIOR_ADMIN, ROLES.DISTRICT_OFFICER),
  validate(updateCheckPostSchema),
  updateCheckPost
);
router.patch(
  '/:id/status',
  authorize(ROLES.SENIOR_ADMIN, ROLES.DISTRICT_OFFICER),
  validate(updateCheckPostStatusSchema),
  updateCheckPostStatus
);

// Officer assignments
router.get('/:id/officers', validate({ params: idParamSchema }), getAssignedOfficers);
router.post(
  '/:id/officers',
  authorize(ROLES.SENIOR_ADMIN, ROLES.DISTRICT_OFFICER),
  validate(assignOfficerSchema),
  assignOfficer
);
router.delete(
  '/:id/officers/:assignmentId',
  authorize(ROLES.SENIOR_ADMIN, ROLES.DISTRICT_OFFICER),
  validate(removeOfficerAssignmentSchema),
  removeOfficerAssignment
);

export default router;
