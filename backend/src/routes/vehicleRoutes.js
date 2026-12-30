import { Router } from 'express';
import {
  createVehicle,
  getVehicleById,
  getVehicleInspectionHistory,
  listVehicles,
  updateVehicle,
} from '../controllers/vehicleController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  createVehicleSchema,
  listVehiclesSchema,
  updateVehicleSchema,
} from '../validators/inspectionValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listVehiclesSchema), listVehicles);
router.post('/', validate(createVehicleSchema), createVehicle);
router.get('/:id', validate({ params: idParamSchema }), getVehicleById);
router.patch('/:id', validate(updateVehicleSchema), updateVehicle);
router.get(
  '/:id/inspections',
  validate({ params: idParamSchema }),
  getVehicleInspectionHistory
);

export default router;
