import { Router } from 'express';
import {
  assignIncident,
  createIncident,
  getIncidentById,
  linkIncidentEvidence,
  listIncidents,
  updateIncidentStatus,
} from '../controllers/incidentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  assignIncidentSchema,
  createIncidentSchema,
  linkIncidentEvidenceSchema,
  listIncidentsSchema,
  updateIncidentStatusSchema,
} from '../validators/violationIncidentValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listIncidentsSchema), listIncidents);
router.post(
  '/',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(createIncidentSchema),
  createIncident
);
router.get('/:id', validate({ params: idParamSchema }), getIncidentById);
router.patch(
  '/:id/status',
  authorize(ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(updateIncidentStatusSchema),
  updateIncidentStatus
);
router.patch(
  '/:id/assign',
  authorize(ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(assignIncidentSchema),
  assignIncident
);
router.post(
  '/:id/evidence',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(linkIncidentEvidenceSchema),
  linkIncidentEvidence
);

export default router;
