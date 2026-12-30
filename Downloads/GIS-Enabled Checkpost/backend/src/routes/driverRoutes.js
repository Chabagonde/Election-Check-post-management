import { Router } from 'express';
import {
  addDriver,
  addPassenger,
  getDriverById,
  getPassengerById,
  listDrivers,
  listPassengers,
  updateDriver,
} from '../controllers/driverController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { ROLES } from '../utils/constants.js';
import { idParamSchema } from '../validators/commonValidator.js';
import {
  addDriverSchema,
  addPassengerSchema,
  listDriversSchema,
  listPassengersSchema,
  updateDriverSchema,
} from '../validators/inspectionValidator.js';

const router = Router();

router.use(authenticate);

// Passengers sub-routes (declared before /:id)
router.get('/passengers', validate(listPassengersSchema), listPassengers);
router.post(
  '/passengers',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  validate(addPassengerSchema),
  addPassenger
);
router.get('/passengers/:id', validate({ params: idParamSchema }), getPassengerById);

// Drivers routes
router.get('/', validate(listDriversSchema), listDrivers);
router.post(
  '/',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  validate(addDriverSchema),
  addDriver
);
router.get('/:id', validate({ params: idParamSchema }), getDriverById);
router.patch(
  '/:id',
  authorize(ROLES.CHECK_POST_OFFICER, ROLES.SENIOR_ADMIN),
  validate(updateDriverSchema),
  updateDriver
);

export default router;
