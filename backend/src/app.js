import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/environment.js';
import { correlationIdMiddleware } from './middleware/correlationId.js';
import { apiRateLimiter } from './middleware/rateLimitMiddleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import apiRouter from './routes/index.js';
import { sendSuccess } from './utils/apiResponse.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Configurable CORS
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (curl, Postman, server-to-server)
      if (!origin) return callback(null, true);
      if (env.corsAllowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Content-Disposition'],
  })
);

// Request correlation ID
app.use(correlationIdMiddleware);

// Body parsers with strict size limits
app.use(express.json({ limit: env.jsonBodyLimit }));
app.use(express.urlencoded({ extended: false, limit: env.jsonBodyLimit }));

// General API rate limiter
app.use('/api', apiRateLimiter);

// Health check endpoint (does not expose secrets or internal topology)
app.get('/health', (_req, res) => {
  return sendSuccess(res, 'Election Check Post Management System API is healthy', {
    service: 'election-checkpost-backend',
    status: 'UP',
    timestamp: new Date().toISOString(),
  });
});

// Versioned API routes
app.use('/api/v1', apiRouter);

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
