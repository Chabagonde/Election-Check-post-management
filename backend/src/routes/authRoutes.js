import { Router } from 'express';
import {
  changePassword,
  getMe,
  login,
  logout,
  register,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authRateLimiter } from '../middleware/rateLimitMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
} from '../validators/authValidator.js';

const router = Router();

router.post('/login', authRateLimiter, validate(loginSchema), login);
router.post('/register', authRateLimiter, validate(registerSchema), register);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);
router.patch(
  '/change-password',
  authenticate,
  authRateLimiter,
  validate(changePasswordSchema),
  changePassword
);

export default router;
