import { Router } from 'express';
import {
  getDashboardSummary,
  getMonitoringOverview,
} from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.use(authenticate);

router.get(
  '/summary',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  getDashboardSummary
);
router.get(
  '/monitoring',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  getMonitoringOverview
);

export default router;
