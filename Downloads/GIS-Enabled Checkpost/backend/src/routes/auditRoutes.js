import { Router } from 'express';
import { getAuditLogById, listAuditLogs } from '../controllers/auditController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import { auditQuerySchema } from '../validators/reportAuditNotificationValidator.js';

const router = Router();

router.use(authenticate);
router.use(authorize(ROLES.SENIOR_ADMIN));

// Strictly read-only / append-only through internal services; no PUT/PATCH/DELETE endpoints exist
router.get('/', validate(auditQuerySchema), listAuditLogs);
router.get('/:id', validate({ params: idParamSchema }), getAuditLogById);

export default router;
