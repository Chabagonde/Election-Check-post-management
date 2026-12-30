import prisma from '../config/database.js';
import {
  assertCheckPostAccess,
  buildDirectCheckPostScope,
} from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { generateCheckPostCode } from '../utils/referenceGenerator.js';

const CHECK_POST_INCLUDE = {
  district: { select: { id: true, code: true, name: true, stateName: true } },
  assignments: {
    where: { isActive: true },
    include: {
      officer: {
        select: {
          id: true,
          username: true,
          fullName: true,
          badgeNumber: true,
          phone: true,
        },
      },
    },
    orderBy: { assignedAt: 'desc' },
  },
  _count: {
    select: {
      inspections: true,
      violations: true,
      incidents: true,
    },
  },
};

export const listDistricts = asyncHandler(async (req, res) => {
  const where =
    req.user.role === ROLES.DISTRICT_OFFICER
      ? { id: req.user.districtId || '__NONE__' }
      : {};

  const districts = await prisma.district.findMany({
    where,
    include: {
      _count: { select: { checkPosts: true, users: true } },
    },
    orderBy: { name: 'asc' },
  });

  return sendSuccess(res, 'Districts retrieved successfully', { districts });
});

export const createDistrict = asyncHandler(async (req, res) => {
  const { code, name, stateName } = req.validated.body;

  const district = await prisma.district.create({
    data: {
      code,
      name,
      stateName: stateName || 'Demo State',
    },
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.DISTRICT_CREATED,
    entityType: 'District',
    entityRef: district.code,
    changes: { name, stateName: district.stateName },
    req,
  });

  return sendSuccess(res, 'District created successfully', { district }, 201);
});

export const createCheckPost = asyncHandler(async (req, res) => {
  const {
    checkPostCode,
    name,
    districtId,
    locationDescription,
    latitude,
    longitude,
    operationalStatus,
  } = req.validated.body;

  const district = await prisma.district.findUnique({ where: { id: districtId } });
  if (!district) throw new AppError('District not found.', 404);

  if (
    req.user.role === ROLES.DISTRICT_OFFICER &&
    req.user.districtId !== districtId
  ) {
    throw new AppError('Access denied. You can only register check posts in your assigned district.', 403);
  }

  const code = checkPostCode || generateCheckPostCode(district.code);

  const checkPost = await prisma.checkPost.create({
    data: {
      checkPostCode: code,
      name,
      districtId,
      locationDescription,
      latitude,
      longitude,
      operationalStatus: operationalStatus || 'ACTIVE',
      isSimulated: false,
    },
    include: CHECK_POST_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.CHECK_POST_CREATED,
    entityType: 'CheckPost',
    entityRef: checkPost.checkPostCode,
    changes: { name, districtId, latitude, longitude, operationalStatus: checkPost.operationalStatus },
    req,
  });

  return sendSuccess(res, 'Check post registered successfully', { checkPost }, 201);
});

export const listCheckPosts = asyncHandler(async (req, res) => {
  const { districtId, status, search } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const scopeWhere = buildDirectCheckPostScope(req.user);
  const where = { ...scopeWhere };

  if (districtId) {
    if (
      req.user.role === ROLES.DISTRICT_OFFICER &&
      req.user.districtId !== districtId
    ) {
      throw new AppError('Access denied. District is outside your authorized scope.', 403);
    }
    where.districtId = districtId;
  }

  if (status) {
    where.operationalStatus = status;
  }

  if (search) {
    where.OR = [
      { checkPostCode: { contains: search } },
      { name: { contains: search } },
      { locationDescription: { contains: search } },
    ];
  }

  const [checkPosts, total] = await Promise.all([
    prisma.checkPost.findMany({
      where,
      include: CHECK_POST_INCLUDE,
      orderBy: { name: 'asc' },
      skip,
      take: limit,
    }),
    prisma.checkPost.count({ where }),
  ]);

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const cpIds = checkPosts.map((cp) => cp.id);

  let todaysMap = new Map();
  let pendingViolationsMap = new Map();
  if (cpIds.length > 0) {
    const [todayRows, pendingViolRows] = await Promise.all([
      prisma.inspection.groupBy({
        by: ['checkPostId'],
        where: {
          checkPostId: { in: cpIds },
          inspectionDate: { gte: startOfToday },
        },
        _count: { _all: true },
      }),
      prisma.violation.groupBy({
        by: ['checkPostId'],
        where: {
          checkPostId: { in: cpIds },
          status: { in: ['OPEN', 'UNDER_REVIEW'] },
        },
        _count: { _all: true },
      }),
    ]);
    todaysMap = new Map(todayRows.map((r) => [r.checkPostId, r._count._all]));
    pendingViolationsMap = new Map(pendingViolRows.map((r) => [r.checkPostId, r._count._all]));
  }

  const enrichedCheckPosts = checkPosts.map((cp) => ({
    ...cp,
    todaysInspections: todaysMap.get(cp.id) || 0,
    pendingViolations: pendingViolationsMap.get(cp.id) || 0,
  }));

  return sendSuccess(res, 'Check posts retrieved successfully', {
    checkPosts: enrichedCheckPosts,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getCheckPostById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  await assertCheckPostAccess(req.user, id);

  const checkPost = await prisma.checkPost.findUnique({
    where: { id },
    include: CHECK_POST_INCLUDE,
  });

  return sendSuccess(res, 'Check post retrieved successfully', { checkPost });
});

export const updateCheckPost = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const payload = req.validated.body;

  const existing = await prisma.checkPost.findUnique({ where: { id } });
  if (!existing) throw new AppError('Check post not found.', 404);

  if (
    req.user.role === ROLES.DISTRICT_OFFICER &&
    existing.districtId !== req.user.districtId
  ) {
    throw new AppError('Access denied. Check post is outside your assigned district.', 403);
  }

  if (payload.districtId) {
    if (
      req.user.role === ROLES.DISTRICT_OFFICER &&
      payload.districtId !== req.user.districtId
    ) {
      throw new AppError('Access denied. Cannot move check post outside your assigned district.', 403);
    }
    const district = await prisma.district.findUnique({ where: { id: payload.districtId } });
    if (!district) throw new AppError('Target district not found.', 404);
  }

  const updated = await prisma.checkPost.update({
    where: { id },
    data: payload,
    include: CHECK_POST_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.CHECK_POST_UPDATED,
    entityType: 'CheckPost',
    entityRef: updated.checkPostCode,
    changes: payload,
    req,
  });

  return sendSuccess(res, 'Check post updated successfully', { checkPost: updated });
});

export const updateCheckPostStatus = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { operationalStatus } = req.validated.body;

  const existing = await prisma.checkPost.findUnique({ where: { id } });
  if (!existing) throw new AppError('Check post not found.', 404);

  if (
    req.user.role === ROLES.DISTRICT_OFFICER &&
    existing.districtId !== req.user.districtId
  ) {
    throw new AppError('Access denied. Check post is outside your assigned district.', 403);
  }

  const updated = await prisma.checkPost.update({
    where: { id },
    data: { operationalStatus },
    include: CHECK_POST_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.CHECK_POST_STATUS_CHANGED,
    entityType: 'CheckPost',
    entityRef: updated.checkPostCode,
    changes: { previousStatus: existing.operationalStatus, newStatus: operationalStatus },
    req,
  });

  return sendSuccess(res, 'Check post operational status updated', { checkPost: updated });
});

export const assignOfficer = asyncHandler(async (req, res) => {
  const { id: checkPostId } = req.validated.params;
  const { officerId, shiftLabel, remarks } = req.validated.body;

  const checkPost = await prisma.checkPost.findUnique({ where: { id: checkPostId } });
  if (!checkPost) throw new AppError('Check post not found.', 404);

  if (
    req.user.role === ROLES.DISTRICT_OFFICER &&
    checkPost.districtId !== req.user.districtId
  ) {
    throw new AppError('Access denied. Check post is outside your assigned district.', 403);
  }

  const officer = await prisma.user.findUnique({
    where: { id: officerId },
    include: { role: true },
  });
  if (!officer || !officer.isActive) {
    throw new AppError('Active officer user not found.', 404);
  }
  if (officer.role.name !== ROLES.CHECK_POST_OFFICER) {
    throw new AppError('Only CHECK_POST_OFFICER users can be assigned to check posts.', 400);
  }
  if (
    req.user.role === ROLES.DISTRICT_OFFICER &&
    officer.districtId &&
    officer.districtId !== req.user.districtId
  ) {
    throw new AppError('Access denied. Officer belongs to a different district.', 403);
  }

  const existingActive = await prisma.officerAssignment.findFirst({
    where: { checkPostId, officerId, isActive: true },
  });
  if (existingActive) {
    throw new AppError('Officer is already actively assigned to this check post.', 409);
  }

  const assignment = await prisma.officerAssignment.create({
    data: {
      checkPostId,
      officerId,
      assignedById: req.user.id,
      shiftLabel: shiftLabel || 'GENERAL',
      remarks: remarks || null,
      isActive: true,
    },
    include: {
      officer: {
        select: { id: true, username: true, fullName: true, badgeNumber: true },
      },
      checkPost: { select: { id: true, checkPostCode: true, name: true } },
    },
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.OFFICER_ASSIGNED,
    entityType: 'OfficerAssignment',
    entityRef: assignment.id,
    changes: {
      checkPostCode: checkPost.checkPostCode,
      officerUsername: officer.username,
      shiftLabel: assignment.shiftLabel,
    },
    req,
  });

  return sendSuccess(res, 'Officer assigned to check post successfully', { assignment }, 201);
});

export const removeOfficerAssignment = asyncHandler(async (req, res) => {
  const { id: checkPostId, assignmentId } = req.validated.params;

  const assignment = await prisma.officerAssignment.findFirst({
    where: { id: assignmentId, checkPostId },
    include: {
      checkPost: { select: { checkPostCode: true, districtId: true } },
      officer: { select: { username: true } },
    },
  });

  if (!assignment) throw new AppError('Officer assignment not found.', 404);
  if (
    req.user.role === ROLES.DISTRICT_OFFICER &&
    assignment.checkPost.districtId !== req.user.districtId
  ) {
    throw new AppError('Access denied. Check post is outside your assigned district.', 403);
  }
  if (!assignment.isActive) {
    throw new AppError('Officer assignment is already inactive/removed.', 400);
  }

  const updated = await prisma.officerAssignment.update({
    where: { id: assignmentId },
    data: { isActive: false, removedAt: new Date() },
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.OFFICER_ASSIGNMENT_REMOVED,
    entityType: 'OfficerAssignment',
    entityRef: assignmentId,
    changes: {
      checkPostCode: assignment.checkPost.checkPostCode,
      officerUsername: assignment.officer.username,
    },
    req,
  });

  return sendSuccess(res, 'Officer assignment removed successfully', { assignment: updated });
});

export const getAssignedOfficers = asyncHandler(async (req, res) => {
  const { id: checkPostId } = req.validated.params;
  await assertCheckPostAccess(req.user, checkPostId);

  const includeHistory = req.query.includeHistory === 'true';

  const assignments = await prisma.officerAssignment.findMany({
    where: {
      checkPostId,
      ...(includeHistory ? {} : { isActive: true }),
    },
    include: {
      officer: {
        select: {
          id: true,
          username: true,
          fullName: true,
          badgeNumber: true,
          phone: true,
          email: true,
          isActive: true,
        },
      },
      assignedBy: { select: { id: true, fullName: true, username: true } },
    },
    orderBy: { assignedAt: 'desc' },
  });

  return sendSuccess(res, 'Assigned officers retrieved successfully', { assignments });
});
