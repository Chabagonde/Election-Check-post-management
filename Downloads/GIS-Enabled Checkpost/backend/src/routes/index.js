import { Router } from 'express';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import checkPostRoutes from './checkPostRoutes.js';
import vehicleRoutes from './vehicleRoutes.js';
import inspectionRoutes from './inspectionRoutes.js';
import driverRoutes from './driverRoutes.js';
import documentRoutes from './documentRoutes.js';
import cashGoodsRoutes from './cashGoodsRoutes.js';
import evidenceRoutes from './evidenceRoutes.js';
import violationRoutes from './violationRoutes.js';
import incidentRoutes from './incidentRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import reportRoutes from './reportRoutes.js';
import auditRoutes from './auditRoutes.js';
import notificationRoutes from './notificationRoutes.js';

const apiRouter = Router();

apiRouter.use('/auth', authRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/checkposts', checkPostRoutes);
apiRouter.use('/vehicles', vehicleRoutes);
apiRouter.use('/inspections', inspectionRoutes);
apiRouter.use('/drivers', driverRoutes);
apiRouter.use('/documents', documentRoutes);
apiRouter.use('/cash-goods', cashGoodsRoutes);
apiRouter.use('/evidence', evidenceRoutes);
apiRouter.use('/violations', violationRoutes);
apiRouter.use('/incidents', incidentRoutes);
apiRouter.use('/dashboard', dashboardRoutes);
apiRouter.use('/reports', reportRoutes);
apiRouter.use('/audit-logs', auditRoutes);
apiRouter.use('/notifications', notificationRoutes);

export default apiRouter;
