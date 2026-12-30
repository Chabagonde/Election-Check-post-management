import { AppError } from '../utils/AppError.js';

export const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        `Forbidden. Required role: ${allowedRoles.join(' or ')}.`,
        403
      )
    );
  }
  return next();
};
