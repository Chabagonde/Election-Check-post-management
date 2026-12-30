import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw) => {
  const defaults = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'https://shivamogga-election-checkpost.vercel.app',
  ];
  if (process.env.VERCEL_URL) {
    defaults.push(`https://${process.env.VERCEL_URL}`);
  }
  if (!raw) return defaults;
  return [
    ...new Set([
      ...defaults,
      ...raw
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ]),
  ];
};

const toPositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET;

if (nodeEnv === 'production' && (!jwtSecret || jwtSecret.length < 32)) {
  throw new Error('JWT_SECRET must be set and at least 32 characters in production.');
}

const defaultUploadRoot = process.env.VERCEL ? '/tmp/uploads' : 'src/uploads';
const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_ROOT || defaultUploadRoot);

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: toPositiveInt(process.env.PORT, 5000),
  databaseUrl: process.env.DATABASE_URL || 'file:./dev.db',
  jwtSecret: jwtSecret || 'dev-only-insecure-secret-change-before-production-use',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  bcryptSaltRounds: toPositiveInt(process.env.BCRYPT_SALT_ROUNDS, 12),
  corsAllowedOrigins: parseOrigins(process.env.CORS_ALLOWED_ORIGINS),
  uploadRoot,
  evidenceUploadDir: path.join(uploadRoot, 'evidence'),
  documentUploadDir: path.join(uploadRoot, 'documents'),
  maxEvidenceFileSizeBytes: toPositiveInt(process.env.MAX_EVIDENCE_FILE_SIZE_MB, 10) * 1024 * 1024,
  maxDocumentFileSizeBytes: toPositiveInt(process.env.MAX_DOCUMENT_FILE_SIZE_MB, 10) * 1024 * 1024,
  authRateLimitWindowMs: toPositiveInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  authRateLimitMaxRequests: toPositiveInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS, 20),
  apiRateLimitWindowMs: toPositiveInt(process.env.API_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  apiRateLimitMaxRequests: toPositiveInt(process.env.API_RATE_LIMIT_MAX_REQUESTS, 300),
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || '1mb',
});
