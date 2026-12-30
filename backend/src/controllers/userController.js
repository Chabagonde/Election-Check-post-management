import prisma from '../config/database.js';
import { hashPassword, sanitizeUser } from '../services/authService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const USER_INCLUDE = {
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
};

export const listUsers = asyncHandler(async (req, res) => {
  const { role, districtId, isActive, search } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const where = {};

  if (req.user.role === ROLES.DISTRICT_OFFICER) {
    // District officers can only monitor users within their assigned district
    where.districtId = req.user.districtId || '__NONE__';
    where.role = { name: { in: [ROLES.CHECK_POST_OFFICER, ROLES.DISTRICT_OFFICER] } };
  } else if (role) {
    where.role = { name: role };
  }

  if (districtId && req.user.role === ROLES.SENIOR_ADMIN) {
    where.districtId = districtId;
  }

  if (isActive !== undefined) {
    where.isActive = isActive === 'true';
  }

  if (search) {
    where.OR = [
      { username: { contains: search } },
      { fullName: { contains: search } },
      { badgeNumber: { contains: search } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: USER_INCLUDE,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return sendSuccess(res, 'Users retrieved successfully', {
    users: users.map(sanitizeUser),
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const user = await prisma.user.findUnique({
    where: { id },
    include: USER_INCLUDE,
  });

  if (!user) throw new AppError('User not found.', 404);

  if (
    req.user.role === ROLES.DISTRICT_OFFICER &&
    user.districtId !== req.user.districtId
  ) {
    throw new AppError('Access denied. User is outside your district.', 403);
  }

  return sendSuccess(res, 'User retrieved successfully', {
    user: sanitizeUser(user),
  });
});

export const createUser = asyncHandler(async (req, res) => {
  const { username, password, fullName, badgeNumber, email, phone, role, districtId } =
    req.validated.body;

  const roleRecord = await prisma.role.findUnique({ where: { name: role } });
  if (!roleRecord) {
    throw new AppError(`Invalid role: ${role}`, 400);
  }

  if (role === ROLES.DISTRICT_OFFICER && !districtId) {
    throw new AppError('districtId is required for DISTRICT_OFFICER accounts.', 400);
  }

  if (districtId) {
    const district = await prisma.district.findUnique({ where: { id: districtId } });
    if (!district) throw new AppError('Specified district does not exist.', 404);
  }

  const passwordHash = await hashPassword(password);

  const created = await prisma.user.create({
    data: {
      username,
      passwordHash,
      fullName,
      badgeNumber: badgeNumber || null,
      email: email || null,
      phone: phone || null,
      roleId: roleRecord.id,
      districtId: districtId || null,
    },
    include: USER_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.USER_CREATED,
    entityType: 'User',
    entityRef: created.username,
    changes: {
      role,
      districtId: districtId || null,
      fullName,
      badgeNumber: badgeNumber || null,
    },
    req,
  });

  return sendSuccess(res, 'User created successfully', { user: sanitizeUser(created) }, 201);
});

export const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const payload = req.validated.body;

  const existing = await prisma.user.findUnique({
    where: { id },
    include: { role: true },
  });
  if (!existing) throw new AppError('User not found.', 404);

  const updateData = {};
  if (payload.fullName !== undefined) updateData.fullName = payload.fullName;
  if (payload.badgeNumber !== undefined) updateData.badgeNumber = payload.badgeNumber;
  if (payload.email !== undefined) updateData.email = payload.email;
  if (payload.phone !== undefined) updateData.phone = payload.phone;
  if (payload.districtId !== undefined) {
    if (payload.districtId) {
      const district = await prisma.district.findUnique({ where: { id: payload.districtId } });
      if (!district) throw new AppError('Specified district does not exist.', 404);
    }
    updateData.districtId = payload.districtId;
  }

  if (payload.role !== undefined) {
    const roleRecord = await prisma.role.findUnique({ where: { name: payload.role } });
    if (!roleRecord) throw new AppError(`Invalid role: ${payload.role}`, 400);
    updateData.roleId = roleRecord.id;
    updateData.tokenVersion = { increment: 1 };
  }

  if (payload.isActive !== undefined) {
    updateData.isActive = payload.isActive;
    if (!payload.isActive) {
      updateData.tokenVersion = { increment: 1 };
    }
  }

  const updated = await prisma.user.update({
    where: { id },
    data: updateData,
    include: USER_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.USER_UPDATED,
    entityType: 'User',
    entityRef: updated.username,
    changes: { updatedFields: Object.keys(payload) },
    req,
  });

  return sendSuccess(res, 'User updated successfully', { user: sanitizeUser(updated) });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { isActive } = req.validated.body;

  if (id === req.user.id && !isActive) {
    throw new AppError('You cannot deactivate your own account.', 400);
  }

  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new AppError('User not found.', 404);

  const updated = await prisma.user.update({
    where: { id },
    data: {
      isActive,
      ...(isActive ? {} : { tokenVersion: { increment: 1 } }),
    },
    include: USER_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.USER_STATUS_CHANGED,
    entityType: 'User',
    entityRef: updated.username,
    changes: { previousIsActive: existing.isActive, newIsActive: isActive },
    req,
  });

  return sendSuccess(res, 'User status updated successfully', { user: sanitizeUser(updated) });
});
