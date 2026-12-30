import { Router } from 'express';
import {
  createCashInspection,
  createGoodsInspection,
  getCashInspectionById,
  getGoodsInspectionById,
  listCashInspections,
  listGoodsInspections,
  updateCashInspection,
  updateGoodsInspection,
} from '../controllers/cashGoodsController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import {
  createCashInspectionSchema,
  createGoodsInspectionSchema,
  listCashInspectionsSchema,
  listGoodsInspectionsSchema,
  updateCashInspectionSchema,
  updateGoodsInspectionSchema,
} from '../validators/cashGoodsValidator.js';
import { idParamSchema } from '../validators/commonValidator.js';

const router = Router();

router.use(authenticate);

// Cash inspections
router.get('/cash', validate(listCashInspectionsSchema), listCashInspections);
router.post(
  '/cash',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  validate(createCashInspectionSchema),
  createCashInspection
);
router.get('/cash/:id', validate({ params: idParamSchema }), getCashInspectionById);
router.patch(
  '/cash/:id',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(updateCashInspectionSchema),
  updateCashInspection
);

// Goods inspections
router.get('/goods', validate(listGoodsInspectionsSchema), listGoodsInspections);
router.post(
  '/goods',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  validate(createGoodsInspectionSchema),
  createGoodsInspection
);
router.get('/goods/:id', validate({ params: idParamSchema }), getGoodsInspectionById);
router.patch(
  '/goods/:id',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN),
  validate(updateGoodsInspectionSchema),
  updateGoodsInspection
);

export default router;
