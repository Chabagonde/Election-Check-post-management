import { Router } from 'express';
import {
  downloadDocumentFile,
  getDocumentById,
  listDocuments,
  submitDocument,
  verifyDocument,
} from '../controllers/documentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { documentUpload } from '../middleware/uploadMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  listDocumentsSchema,
  submitDocumentSchema,
  verifyDocumentSchema,
} from '../validators/documentValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listDocumentsSchema), listDocuments);
router.post(
  '/',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  documentUpload.single('file'),
  validate(submitDocumentSchema),
  submitDocument
);
router.get('/:id', validate({ params: idParamSchema }), getDocumentById);
router.get('/:id/file', validate({ params: idParamSchema }), downloadDocumentFile);
router.patch(
  '/:id/verify',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(verifyDocumentSchema),
  verifyDocument
);

export default router;
