import { Router } from 'express';
import {
  getCashInspectionReport,
  getCheckPostReport,
  getDistrictReport,
  getGoodsInspectionReport,
  getIncidentReport,
  getOfficerActivityReport,
  getVehicleInspectionReport,
  getViolationReport,
} from '../controllers/reportController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { reportFilterQuerySchema } from '../validators/reportAuditNotificationValidator.js';

const router = Router();

router.use(authenticate);
router.use(authorize(ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN));

router.get('/districts', validate(reportFilterQuerySchema), getDistrictReport);
router.get('/checkposts', validate(reportFilterQuerySchema), getCheckPostReport);
router.get('/inspections', validate(reportFilterQuerySchema), getVehicleInspectionReport);
router.get('/violations', validate(reportFilterQuerySchema), getViolationReport);
router.get('/incidents', validate(reportFilterQuerySchema), getIncidentReport);
router.get('/cash-inspections', validate(reportFilterQuerySchema), getCashInspectionReport);
router.get('/goods-inspections', validate(reportFilterQuerySchema), getGoodsInspectionReport);
router.get('/officer-activity', validate(reportFilterQuerySchema), getOfficerActivityReport);

export default router;
