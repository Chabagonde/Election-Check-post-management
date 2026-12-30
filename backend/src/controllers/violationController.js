import prisma from '../config/database.js';
import {
  assertCheckPostAccess,
  assertInspectionAccess,
  getAuthorizedCheckPostIds,
} from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { notifyOversightUsers } from '../services/notificationService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { generateViolationRef } from '../utils/referenceGenerator.js';

const VIOLATION_INCLUDE = {
  inspection: { select: { id: true, referenceNumber: true } },
  checkPost: {
    select: {
      id: true,
      checkPostCode: true,
      name: true,
      district: { select: { id: true, code: true, name: true } },
    },
  },
  reportingOfficer: { select: { id: true, fullName: true, badgeNumber: true } },
  evidence: {
    where: { isDeleted: false },
    select: { id: true, referenceNumber: true, fileType: true, uploadTimestamp: true },
  },
};

export const createViolation = asyncHandler(async (req, res) => {
  const {
    category,
    description,
    inspectionId,
    vehicleRegistration,
    occurredAt,
    severity,
    evidenceIds,
  } = req.validated.body;

  const inspection = await assertInspectionAccess(req.user, inspectionId);

  const normalizedReg = (vehicleRegistration || inspection.vehicle.registrationNumber)
    .replace(/\s+/g, '')
    .toUpperCase();

  const violation = await prisma.violation.create({
    data: {
      referenceNumber: generateViolationRef(),
      category,
      description,
      vehicleRegistration: normalizedReg,
      inspectionId: inspection.id,
      checkPostId: inspection.checkPostId,
      reportingOfficerId: req.user.id,
      occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
      severity: severity || 'MEDIUM',
      status: 'OPEN',
    },
  });

  if (evidenceIds?.length) {
    await prisma.evidence.updateMany({
      where: {
        id: { in: evidenceIds },
        checkPostId: inspection.checkPostId,
        isDeleted: false,
      },
      data: { violationId: violation.id },
    });
  }

  // Update inspection violationStatus to reflect an active violation
  await prisma.inspection.update({
    where: { id: inspection.id },
    data: {
      violationStatus: 'POTENTIAL',
      inspectionStatus: 'FLAGGED',
    },
  });

  await notifyOversightUsers({
    districtId: inspection.checkPost.districtId,
    category: 'VIOLATION_ALERT',
    title: `New ${violation.severity} violation: ${violation.referenceNumber}`,
    message: `${category} reported for vehicle ${normalizedReg} at ${inspection.checkPost.name}.`,
    entityType: 'Violation',
    entityRef: violation.referenceNumber,
    excludeUserId: req.user.id,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.VIOLATION_CREATED,
    entityType: 'Violation',
    entityRef: violation.referenceNumber,
    changes: {
      category,
      severity: violation.severity,
      inspectionRef: inspection.referenceNumber,
      vehicleRegistration: normalizedReg,
    },
    req,
  });

  const hydrated = await prisma.violation.findUnique({
    where: { id: violation.id },
    include: VIOLATION_INCLUDE,
  });

  return sendSuccess(res, 'Violation reported successfully', { violation: hydrated }, 201);
});

export const listViolations = asyncHandler(async (req, res) => {
  const {
    search,
    districtId,
    checkPostId,
    inspectionId,
    category,
    severity,
    status,
    startDate,
    endDate,
  } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const where = {};

  if (authorizedIds !== null) where.checkPostId = { in: authorizedIds };
  if (checkPostId) {
    if (authorizedIds !== null && !authorizedIds.includes(checkPostId)) {
      throw new AppError('Access denied for the requested check post.', 403);
    }
    where.checkPostId = checkPostId;
  }
  if (districtId) where.checkPost = { districtId };
  if (inspectionId) where.inspectionId = inspectionId;
  if (category) where.category = category;
  if (severity) where.severity = severity;
  if (status) where.status = status;

  if (search) {
    where.OR = [
      { referenceNumber: { contains: search.toUpperCase() } },
      { vehicleRegistration: { contains: search.replace(/\s+/g, '').toUpperCase() } },
      { description: { contains: search } },
    ];
  }

  if (startDate || endDate) {
    where.occurredAt = {};
    if (startDate) where.occurredAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setUTCHours(23, 59, 59, 999);
      where.occurredAt.lte = end;
    }
  }

  const [violations, total] = await Promise.all([
    prisma.violation.findMany({
      where,
      include: VIOLATION_INCLUDE,
      orderBy: { occurredAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.violation.count({ where }),
  ]);

  return sendSuccess(res, 'Violations retrieved successfully', {
    violations,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getViolationById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const violation = await prisma.violation.findUnique({
    where: { id },
    include: VIOLATION_INCLUDE,
  });
  if (!violation) throw new AppError('Violation not found.', 404);

  await assertCheckPostAccess(req.user, violation.checkPostId);
  return sendSuccess(res, 'Violation retrieved successfully', { violation });
});

export const updateViolation = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { status, severity, description, resolutionRemarks, evidenceIds } =
    req.validated.body;

  const existing = await prisma.violation.findUnique({ where: { id } });
  if (!existing) throw new AppError('Violation not found.', 404);
  await assertCheckPostAccess(req.user, existing.checkPostId);

  const data = {};
  if (status !== undefined) data.status = status;
  if (severity !== undefined) data.severity = severity;
  if (description !== undefined) data.description = description;
  if (resolutionRemarks !== undefined) data.resolutionRemarks = resolutionRemarks;

  await prisma.violation.update({ where: { id }, data });

  if (evidenceIds?.length) {
    await prisma.evidence.updateMany({
      where: {
        id: { in: evidenceIds },
        checkPostId: existing.checkPostId,
        isDeleted: false,
      },
      data: { violationId: id },
    });
  }

  if (status === 'CONFIRMED') {
    await prisma.inspection.update({
      where: { id: existing.inspectionId },
      data: { violationStatus: 'CONFIRMED' },
    });
  } else if (status === 'DISMISSED') {
    const remaining = await prisma.violation.count({
      where: {
        inspectionId: existing.inspectionId,
        id: { not: id },
        status: { in: ['OPEN', 'UNDER_REVIEW', 'CONFIRMED'] },
      },
    });
    if (remaining === 0) {
      await prisma.inspection.update({
        where: { id: existing.inspectionId },
        data: { violationStatus: 'CLEARED' },
      });
    }
  }

  const hydrated = await prisma.violation.findUnique({
    where: { id },
    include: VIOLATION_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.VIOLATION_UPDATED,
    entityType: 'Violation',
    entityRef: existing.referenceNumber,
    changes: { previousStatus: existing.status, newStatus: status || existing.status, severity },
    req,
  });

  return sendSuccess(res, 'Violation updated successfully', { violation: hydrated });
});
