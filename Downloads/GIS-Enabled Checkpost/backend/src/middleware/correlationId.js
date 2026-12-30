import crypto from 'node:crypto';

export const correlationIdMiddleware = (req, res, next) => {
  const incoming = req.headers['x-request-id'] || req.headers['x-correlation-id'];
  const correlationId =
    typeof incoming === 'string' && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();

  req.correlationId = correlationId;
  res.setHeader('X-Request-Id', correlationId);
  next();
};
