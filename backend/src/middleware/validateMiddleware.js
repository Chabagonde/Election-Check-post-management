import { AppError } from '../utils/AppError.js';

const formatZodIssues = (issues = []) =>
  issues.map((issue) => ({
    field: issue.path.join('.') || 'request',
    message: issue.message,
  }));

/**
 * Validates req.body, req.query, and/or req.params against Zod schemas.
 * Stores parsed output under req.validated (compatible with Express 5 read-only req.query).
 */
export const validate = (schemas = {}) => (req, _res, next) => {
  const errors = [];
  const validated = {};

  if (schemas.params) {
    const result = schemas.params.safeParse(req.params);
    if (!result.success) {
      errors.push(...formatZodIssues(result.error.issues));
    } else {
      validated.params = result.data;
    }
  }

  if (schemas.query) {
    const result = schemas.query.safeParse(req.query);
    if (!result.success) {
      errors.push(...formatZodIssues(result.error.issues));
    } else {
      validated.query = result.data;
    }
  }

  if (schemas.body) {
    const result = schemas.body.safeParse(req.body ?? {});
    if (!result.success) {
      errors.push(...formatZodIssues(result.error.issues));
    } else {
      validated.body = result.data;
    }
  }

  if (errors.length > 0) {
    return next(new AppError('Validation failed', 400, errors));
  }

  req.validated = { ...(req.validated || {}), ...validated };
  return next();
};
