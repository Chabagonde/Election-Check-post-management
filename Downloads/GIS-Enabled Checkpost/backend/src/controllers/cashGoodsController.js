import prisma from '../config/database.js';
import {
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
import {
  generateCashInspectionRef,
  generateGoodsInspectionRef,
} from '../utils/referenceGenerator.js';

export const createCashInspection = asyncHandler(async (req, res) => {
  const {
    inspectionId,
    declaredAmount,
    inspectedAmount,
    currency,
    inspectedAt,
    remarks,
    reviewStatus,
  } = req.validated.body;

  const inspection = await assertInspectionAccess(req.user, inspectionId);

  const discrepancyAmount = Number((inspectedAmount - declaredAmount).toFixed(2));
  const hasDiscrepancy = Math.abs(discrepancyAmount) > 0.009;
  const resolvedStatus =
    reviewStatus || (hasDiscrepancy ? 'FLAGGED_FOR_REVIEW' : 'RECORDED');

  const record = await prisma.cashInspection.create({
    data: {
      referenceNumber: generateCashInspectionRef(),
      inspectionId: inspection.id,
      officerId: req.user.id,
      declaredAmount,
      inspectedAmount,
      discrepancyAmount,
      hasDiscrepancy,
      currency: (currency || 'INR').toUpperCase(),
      inspectedAt: inspectedAt ? new Date(inspectedAt) : new Date(),
      remarks: remarks || null,
      reviewStatus: resolvedStatus,
    },
    include: {
      inspection: { select: { id: true, referenceNumber: true, checkPostId: true } },
      officer: { select: { id: true, fullName: true, badgeNumber: true } },
    },
  });

  if (hasDiscrepancy) {
    await notifyOversightUsers({
      districtId: inspection.checkPost.districtId,
      category: 'VIOLATION_ALERT',
      title: `Cash discrepancy reported (${record.referenceNumber})`,
      message: `Discrepancy of ${record.currency} ${discrepancyAmount} observed during inspection ${inspection.referenceNumber}.`,
      entityType: 'CashInspection',
      entityRef: record.referenceNumber,
      excludeUserId: req.user.id,
    });
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.CASH_INSPECTION_CREATED,
    entityType: 'CashInspection',
    entityRef: record.referenceNumber,
    changes: {
      inspectionRef: inspection.referenceNumber,
      declaredAmount,
      inspectedAmount,
      discrepancyAmount,
      reviewStatus: resolvedStatus,
    },
    req,
  });

  return sendSuccess(res, 'Cash inspection recorded successfully', { cashInspection: record }, 201);
});

export const updateCashInspection = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const payload = req.validated.body;

  const existing = await prisma.cashInspection.findUnique({ where: { id } });
  if (!existing) throw new AppError('Cash inspection record not found.', 404);

  await assertInspectionAccess(req.user, existing.inspectionId);

  const declared = payload.declaredAmount ?? existing.declaredAmount;
  const inspected = payload.inspectedAmount ?? existing.inspectedAmount;
  const discrepancyAmount = Number((inspected - declared).toFixed(2));
  const hasDiscrepancy = Math.abs(discrepancyAmount) > 0.009;

  const updated = await prisma.cashInspection.update({
    where: { id },
    data: {
      declaredAmount: declared,
      inspectedAmount: inspected,
      discrepancyAmount,
      hasDiscrepancy,
      ...(payload.remarks !== undefined ? { remarks: payload.remarks } : {}),
      ...(payload.reviewStatus !== undefined ? { reviewStatus: payload.reviewStatus } : {}),
    },
    include: {
      inspection: { select: { id: true, referenceNumber: true, checkPostId: true } },
      officer: { select: { id: true, fullName: true, badgeNumber: true } },
    },
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.CASH_INSPECTION_UPDATED,
    entityType: 'CashInspection',
    entityRef: updated.referenceNumber,
    changes: { declaredAmount: declared, inspectedAmount: inspected, reviewStatus: updated.reviewStatus },
    req,
  });

  return sendSuccess(res, 'Cash inspection updated successfully', { cashInspection: updated });
});

export const listCashInspections = asyncHandler(async (req, res) => {
  const { inspectionId, checkPostId, districtId, hasDiscrepancy, reviewStatus, startDate, endDate } =
    req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const inspectionFilter = {};
  if (authorizedIds !== null) inspectionFilter.checkPostId = { in: authorizedIds };
  if (checkPostId) inspectionFilter.checkPostId = checkPostId;
  if (districtId) inspectionFilter.checkPost = { districtId };

  const where = {};
  if (inspectionId) {
    await assertInspectionAccess(req.user, inspectionId);
    where.inspectionId = inspectionId;
  } else if (Object.keys(inspectionFilter).length > 0) {
    where.inspection = inspectionFilter;
  }

  if (hasDiscrepancy !== undefined) where.hasDiscrepancy = hasDiscrepancy === 'true';
  if (reviewStatus) where.reviewStatus = reviewStatus;
  if (startDate || endDate) {
    where.inspectedAt = {};
    if (startDate) where.inspectedAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setUTCHours(23, 59, 59, 999);
      where.inspectedAt.lte = end;
    }
  }

  const [records, total] = await Promise.all([
    prisma.cashInspection.findMany({
      where,
      include: {
        inspection: {
          select: {
            id: true,
            referenceNumber: true,
            checkPost: { select: { id: true, checkPostCode: true, name: true } },
            vehicle: { select: { registrationNumber: true } },
          },
        },
        officer: { select: { id: true, fullName: true, badgeNumber: true } },
      },
      orderBy: { inspectedAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.cashInspection.count({ where }),
  ]);

  return sendSuccess(res, 'Cash inspections retrieved successfully', {
    cashInspections: records,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getCashInspectionById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const record = await prisma.cashInspection.findUnique({
    where: { id },
    include: {
      inspection: {
        select: {
          id: true,
          referenceNumber: true,
          checkPostId: true,
          vehicle: { select: { registrationNumber: true } },
        },
      },
      officer: { select: { id: true, fullName: true, badgeNumber: true } },
    },
  });
  if (!record) throw new AppError('Cash inspection record not found.', 404);
  await assertInspectionAccess(req.user, record.inspectionId);
  return sendSuccess(res, 'Cash inspection retrieved successfully', { cashInspection: record });
});

export const createGoodsInspection = asyncHandler(async (req, res) => {
  const {
    inspectionId,
    vehicleId,
    goodsDescription,
    quantity,
    unit,
    estimatedValue,
    hasDiscrepancy,
    remarks,
    reviewStatus,
  } = req.validated.body;

  const inspection = await assertInspectionAccess(req.user, inspectionId);
  const resolvedVehicleId = vehicleId || inspection.vehicleId;
  const flagged = Boolean(hasDiscrepancy);
  const resolvedStatus = reviewStatus || (flagged ? 'FLAGGED_FOR_REVIEW' : 'RECORDED');

  const record = await prisma.goodsInspection.create({
    data: {
      referenceNumber: generateGoodsInspectionRef(),
      inspectionId: inspection.id,
      vehicleId: resolvedVehicleId,
      officerId: req.user.id,
      goodsDescription,
      quantity,
      unit: unit || 'UNITS',
      estimatedValue,
      hasDiscrepancy: flagged,
      remarks: remarks || null,
      reviewStatus: resolvedStatus,
    },
    include: {
      inspection: { select: { id: true, referenceNumber: true, checkPostId: true } },
      vehicle: { select: { id: true, registrationNumber: true } },
      officer: { select: { id: true, fullName: true, badgeNumber: true } },
    },
  });

  if (flagged) {
    await notifyOversightUsers({
      districtId: inspection.checkPost.districtId,
      category: 'VIOLATION_ALERT',
      title: `Goods discrepancy reported (${record.referenceNumber})`,
      message: `Discrepancy flagged for goods inspection on ${inspection.referenceNumber}: ${goodsDescription.slice(0, 120)}.`,
      entityType: 'GoodsInspection',
      entityRef: record.referenceNumber,
      excludeUserId: req.user.id,
    });
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.GOODS_INSPECTION_CREATED,
    entityType: 'GoodsInspection',
    entityRef: record.referenceNumber,
    changes: {
      inspectionRef: inspection.referenceNumber,
      quantity,
      estimatedValue,
      hasDiscrepancy: flagged,
    },
    req,
  });

  return sendSuccess(res, 'Goods inspection recorded successfully', { goodsInspection: record }, 201);
});

export const updateGoodsInspection = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const payload = req.validated.body;

  const existing = await prisma.goodsInspection.findUnique({ where: { id } });
  if (!existing) throw new AppError('Goods inspection record not found.', 404);
  await assertInspectionAccess(req.user, existing.inspectionId);

  const updated = await prisma.goodsInspection.update({
    where: { id },
    data: payload,
    include: {
      inspection: { select: { id: true, referenceNumber: true, checkPostId: true } },
      vehicle: { select: { id: true, registrationNumber: true } },
      officer: { select: { id: true, fullName: true, badgeNumber: true } },
    },
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.GOODS_INSPECTION_UPDATED,
    entityType: 'GoodsInspection',
    entityRef: updated.referenceNumber,
    changes: payload,
    req,
  });

  return sendSuccess(res, 'Goods inspection updated successfully', { goodsInspection: updated });
});

export const listGoodsInspections = asyncHandler(async (req, res) => {
  const {
    inspectionId,
    vehicleId,
    checkPostId,
    districtId,
    hasDiscrepancy,
    reviewStatus,
    startDate,
    endDate,
  } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const inspectionFilter = {};
  if (authorizedIds !== null) inspectionFilter.checkPostId = { in: authorizedIds };
  if (checkPostId) inspectionFilter.checkPostId = checkPostId;
  if (districtId) inspectionFilter.checkPost = { districtId };

  const where = {};
  if (inspectionId) {
    await assertInspectionAccess(req.user, inspectionId);
    where.inspectionId = inspectionId;
  } else if (Object.keys(inspectionFilter).length > 0) {
    where.inspection = inspectionFilter;
  }

  if (vehicleId) where.vehicleId = vehicleId;
  if (hasDiscrepancy !== undefined) where.hasDiscrepancy = hasDiscrepancy === 'true';
  if (reviewStatus) where.reviewStatus = reviewStatus;
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setUTCHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }

  const [records, total] = await Promise.all([
    prisma.goodsInspection.findMany({
      where,
      include: {
        inspection: {
          select: {
            id: true,
            referenceNumber: true,
            checkPost: { select: { id: true, checkPostCode: true, name: true } },
          },
        },
        vehicle: { select: { id: true, registrationNumber: true } },
        officer: { select: { id: true, fullName: true, badgeNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.goodsInspection.count({ where }),
  ]);

  return sendSuccess(res, 'Goods inspections retrieved successfully', {
    goodsInspections: records,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getGoodsInspectionById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const record = await prisma.goodsInspection.findUnique({
    where: { id },
    include: {
      inspection: { select: { id: true, referenceNumber: true, checkPostId: true } },
      vehicle: { select: { id: true, registrationNumber: true } },
      officer: { select: { id: true, fullName: true, badgeNumber: true } },
    },
  });
  if (!record) throw new AppError('Goods inspection record not found.', 404);
  await assertInspectionAccess(req.user, record.inspectionId);
  return sendSuccess(res, 'Goods inspection retrieved successfully', { goodsInspection: record });
});
