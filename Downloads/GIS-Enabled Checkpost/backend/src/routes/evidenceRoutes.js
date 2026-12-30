import { Router } from 'express';
import {
  deleteEvidenceRetention,
  downloadEvidenceFile,
  getEvidenceById,
  listEvidence,
  uploadEvidence,
} from '../controllers/evidenceController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { evidenceUpload } from '../middleware/uploadMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  deleteEvidenceSchema,
  listEvidenceSchema,
  uploadEvidenceSchema,
} from '../validators/evidenceValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listEvidenceSchema), listEvidence);
router.post(
  '/',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  evidenceUpload.single('file'),
  validate(uploadEvidenceSchema),
  uploadEvidence
);
router.get('/:id', validate({ params: idParamSchema }), getEvidenceById);
router.get('/:id/file', validate({ params: idParamSchema }), downloadEvidenceFile);

// Authorized retention deletion only (SENIOR_ADMIN)
router.delete(
  '/:id',
  authorize(ROLES.SENIOR_ADMIN),
  validate(deleteEvidenceSchema),
  deleteEvidenceRetention
);

export default router;
