import multer from 'multer';
import { Prisma } from '@prisma/client';
import { env } from '../config/environment.js';
import { sendError } from '../utils/apiResponse.js';

export const notFoundHandler = (req, res) => {
  return sendError(
    res,
    `Route not found: ${req.method} ${req.originalUrl}`,
    404,
    [{ field: 'route', message: 'Endpoint does not exist' }]
  );
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  if (err?.isOperational) {
    return sendError(res, err.message, err.statusCode || 400, err.errors || []);
  }

  // Multer upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 'Uploaded file exceeds the maximum allowed size.', 413, [
        { field: 'file', message: err.message },
      ]);
    }
    return sendError(res, 'File upload failed.', 400, [
      { field: err.field || 'file', message: err.message },
    ]);
  }

  // Malformed JSON body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 'Invalid JSON payload.', 400, [
      { field: 'body', message: 'Request body must be valid JSON' },
    ]);
  }

  // Prisma known errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target)
        ? err.meta.target.join(', ')
        : 'unique field';
      return sendError(res, `A record with the same ${target} already exists.`, 409, [
        { field: target, message: 'Duplicate value is not allowed' },
      ]);
    }
    if (err.code === 'P2025') {
      return sendError(res, 'Requested record was not found.', 404);
    }
    if (err.code === 'P2003') {
      return sendError(
        res,
        'Operation blocked by related records or invalid foreign key reference.',
        409
      );
    }
  }

  // Unexpected server errors
  if (!env.isTest) {
    console.error(`[ERROR][${req.correlationId || 'no-cid'}]`, err);
  }

  return sendError(
    res,
    env.isProduction ? 'Internal server error.' : err.message || 'Internal server error.',
    500,
    []
  );
};
