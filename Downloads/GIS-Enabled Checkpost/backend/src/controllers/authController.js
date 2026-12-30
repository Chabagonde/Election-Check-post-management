import prisma from '../config/database.js';
import {
  hashPassword,
  sanitizeUser,
  signAccessToken,
  verifyPassword,
} from '../services/authService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';

export const login = asyncHandler(async (req, res) => {
  const { username, password } = req.validated.body;
  const identifier = username.trim();
  const normalizedEmail = identifier.toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { username: identifier },
        { username: normalizedEmail },
        { email: normalizedEmail },
      ],
    },
    include: {
      role: true,
      district: true,
      assignments: {
        where: { isActive: true },
        include: {
          checkPost: {
            select: { id: true, checkPostCode: true, name: true, districtId: true },
          },
        },
      },
    },
  });

  if (!user || !user.isActive) {
    await recordAudit({
      userId: user?.id || null,
      action: AUDIT_ACTIONS.AUTH_LOGIN_FAILED,
      entityType: 'User',
      entityRef: username,
      changes: { reason: user ? 'Account inactive' : 'User not found' },
      req,
    });
    throw new AppError('Invalid username or password.', 401);
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    await recordAudit({
      userId: user.id,
      action: AUDIT_ACTIONS.AUTH_LOGIN_FAILED,
      entityType: 'User',
      entityRef: user.username,
      changes: { reason: 'Invalid password' },
      req,
    });
    throw new AppError('Invalid username or password.', 401);
  }

  const { token, expiresAt } = signAccessToken(user);

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  await recordAudit({
    userId: user.id,
    action: AUDIT_ACTIONS.AUTH_LOGIN,
    entityType: 'User',
    entityRef: user.username,
    changes: { role: user.role.name },
    req,
  });

  return sendSuccess(res, 'Login successful', {
    accessToken: token,
    tokenType: 'Bearer',
    expiresAt: expiresAt.toISOString(),
    user: sanitizeUser({ ...user, lastLoginAt: new Date() }),
  });
});

export const register = asyncHandler(async (req, res) => {
  const { fullName, username: rawIdentifier, password, role: requestedRole } = req.validated.body;
  const trimmed = rawIdentifier.trim();
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  const email = isEmail ? trimmed.toLowerCase() : null;
  const username = isEmail
    ? trimmed
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '_')
        .slice(0, 60)
    : trimmed.toLowerCase();

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { username },
        ...(email ? [{ email }] : []),
      ],
    },
  });
  if (existing) {
    throw new AppError(
      'An account with this email or username already exists. Please log in instead.',
      409
    );
  }

  const roleName = requestedRole || 'CHECK_POST_OFFICER';
  const role = await prisma.role.findUnique({ where: { name: roleName } });
  if (!role) {
    throw new AppError(`Role ${roleName} is not configured in the database.`, 400);
  }

  const defaultDistrict = await prisma.district.findFirst({
    orderBy: { createdAt: 'asc' },
  });

  const passwordHash = await hashPassword(password);
  const badgePrefix =
    roleName === 'SENIOR_ADMIN' ? 'SO' : roleName === 'DISTRICT_OFFICER' ? 'DO' : 'CPO';
  const badgeNumber = `${badgePrefix}-${Date.now().toString().slice(-6)}`;

  const created = await prisma.user.create({
    data: {
      username,
      email,
      fullName: fullName.trim(),
      passwordHash,
      badgeNumber,
      roleId: role.id,
      districtId: roleName === 'SENIOR_ADMIN' ? null : defaultDistrict?.id || null,
      isActive: true,
      lastLoginAt: new Date(),
    },
  });

  // Auto-assign new Check Post Officers to active check posts so they can immediately inspect vehicles
  if (roleName === 'CHECK_POST_OFFICER') {
    const activePosts = await prisma.checkPost.findMany({
      where: { operationalStatus: 'ACTIVE' },
      select: { id: true },
    });
    if (activePosts.length > 0) {
      await prisma.officerAssignment.createMany({
        data: activePosts.map((cp) => ({
          checkPostId: cp.id,
          officerId: created.id,
          assignedById: created.id,
          shiftLabel: 'GENERAL',
          remarks: 'Auto-assigned on officer registration',
          isActive: true,
        })),
      });
    }
  }

  const fullUser = await prisma.user.findUnique({
    where: { id: created.id },
    include: {
      role: true,
      district: true,
      assignments: {
        where: { isActive: true },
        include: {
          checkPost: {
            select: { id: true, checkPostCode: true, name: true, districtId: true },
          },
        },
      },
    },
  });

  const { token, expiresAt } = signAccessToken(fullUser);

  await recordAudit({
    userId: fullUser.id,
    action: AUDIT_ACTIONS.USER_CREATED,
    entityType: 'User',
    entityRef: fullUser.username,
    changes: { role: roleName, source: 'SELF_REGISTRATION' },
    req,
  });

  await recordAudit({
    userId: fullUser.id,
    action: AUDIT_ACTIONS.AUTH_LOGIN,
    entityType: 'User',
    entityRef: fullUser.username,
    changes: { role: roleName },
    req,
  });

  return sendSuccess(
    res,
    'Account registered and logged in successfully',
    {
      accessToken: token,
      tokenType: 'Bearer',
      expiresAt: expiresAt.toISOString(),
      user: sanitizeUser(fullUser),
    },
    201
  );
});

export const logout = asyncHandler(async (req, res) => {
  await prisma.revokedToken.upsert({
    where: { jti: req.auth.jti },
    update: {},
    create: {
      jti: req.auth.jti,
      userId: req.user.id,
      expiresAt: req.auth.exp,
    },
  });

  // Opportunistic cleanup of expired revoked tokens
  await prisma.revokedToken.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.AUTH_LOGOUT,
    entityType: 'User',
    entityRef: req.user.username,
    req,
  });

  return sendSuccess(res, 'Logout successful. Token has been invalidated.', {});
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: {
      role: true,
      district: true,
      assignments: {
        where: { isActive: true },
        include: {
          checkPost: {
            select: {
              id: true,
              checkPostCode: true,
              name: true,
              districtId: true,
              operationalStatus: true,
            },
          },
        },
      },
    },
  });

  if (!user) throw new AppError('User not found.', 404);
  return sendSuccess(res, 'Current user retrieved successfully', {
    user: sanitizeUser(user),
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.validated.body;

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) throw new AppError('User not found.', 404);

  const isValid = await verifyPassword(currentPassword, user.passwordHash);
  if (!isValid) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const newHash = await hashPassword(newPassword);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: newHash,
      tokenVersion: { increment: 1 },
    },
  });

  await recordAudit({
    userId: user.id,
    action: AUDIT_ACTIONS.AUTH_PASSWORD_CHANGED,
    entityType: 'User',
    entityRef: user.username,
    changes: { note: 'Password updated and previous sessions invalidated' },
    req,
  });

  return sendSuccess(
    res,
    'Password changed successfully. Please log in again with your new password.',
    {}
  );
});
