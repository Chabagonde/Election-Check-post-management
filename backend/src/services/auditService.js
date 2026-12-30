import prisma from '../config/database.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'authorization',
  'jwtSecret',
]);

const redactSensitive = (value) => {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (typeof value === 'object') {
    if (value instanceof Date) return value.toISOString();
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(k)) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = redactSensitive(v);
      }
    }
    return clean;
  }
  return value;
};

/**
 * Append-only audit log writer. Never throws to avoid breaking primary operations
 * unless explicitly requested via strict mode.
 */
export const recordAudit = async ({
  userId = null,
  action,
  entityType,
  entityRef = null,
  changes = null,
  req = null,
  correlationId = null,
}) => {
  try {
    const safeChanges = changes ? JSON.stringify(redactSensitive(changes)) : null;
    await prisma.auditLog.create({
      data: {
        userId,
        action,
        entityType,
        entityRef: entityRef ? String(entityRef) : null,
        changesJson: safeChanges,
        correlationId: correlationId || req?.correlationId || null,
        ipAddress: req?.ip || req?.socket?.remoteAddress || null,
        userAgent: req?.headers?.['user-agent']?.slice(0, 255) || null,
      },
    });
  } catch (err) {
    // Log silently on stderr so primary workflow still completes, while surfacing operational fault
    console.error('[AUDIT_LOG_ERROR]', err.message);
  }
};
