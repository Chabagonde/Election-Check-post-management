import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment.js';

export const hashPassword = async (plainPassword) => {
  return bcrypt.hash(plainPassword, env.bcryptSaltRounds);
};

export const verifyPassword = async (plainPassword, passwordHash) => {
  return bcrypt.compare(plainPassword, passwordHash);
};

export const signAccessToken = (user) => {
  const jti = crypto.randomUUID();
  const payload = {
    sub: user.id,
    username: user.username,
    role: user.role.name,
    districtId: user.districtId || null,
    tokenVersion: user.tokenVersion,
    jti,
  };

  const token = jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
    issuer: 'election-checkpost-api',
    audience: 'election-checkpost-client',
  });

  const decoded = jwt.decode(token);
  const expiresAt = decoded?.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 8 * 3600 * 1000);

  return { token, jti, expiresAt };
};

export const verifyAccessToken = (token) => {
  return jwt.verify(token, env.jwtSecret, {
    issuer: 'election-checkpost-api',
    audience: 'election-checkpost-client',
  });
};

export const sanitizeUser = (user) => {
  if (!user) return null;
  const activeAssignments = (user.assignments || []).filter((a) => a.isActive);
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    badgeNumber: user.badgeNumber,
    email: user.email,
    phone: user.phone,
    role: user.role?.name || user.role,
    districtId: user.districtId,
    district: user.district
      ? { id: user.district.id, code: user.district.code, name: user.district.name }
      : null,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    assignedCheckPosts: activeAssignments.map((a) => ({
      assignmentId: a.id,
      checkPostId: a.checkPostId,
      shiftLabel: a.shiftLabel,
      checkPostCode: a.checkPost?.checkPostCode,
      checkPostName: a.checkPost?.name,
      districtId: a.checkPost?.districtId,
    })),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};
