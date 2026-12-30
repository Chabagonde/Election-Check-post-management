import prisma from '../config/database.js';
import {
  assertCheckPostAccess,
  assertInspectionAccess,
  getAuthorizedCheckPostIds,
} from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import {
  formatDDMM,
  formatModule2InspectionRef,
} from '../utils/referenceGenerator.js';

const INSPECTION_LIST_INCLUDE = {
  vehicle: true,
  checkPost: {
    include: { district: { select: { id: true, code: true, name: true } } },
  },
  officer: {
    select: { id: true, username: true, fullName: true, badgeNumber: true },
  },
  driver: true,
  _count: {
    select: {
      passengers: true,
      documentVerifications: true,
      cashInspections: true,
      goodsInspections: true,
      evidence: true,
      violations: true,
      incidents: true,
    },
  },
};

const INSPECTION_DETAIL_INCLUDE = {
  vehicle: true,
  checkPost: {
    include: { district: { select: { id: true, code: true, name: true } } },
  },
  officer: {
    select: { id: true, username: true, fullName: true, badgeNumber: true },
  },
  driver: true,
  passengers: true,
  documentVerifications: {
    include: {
      submittedBy: { select: { id: true, fullName: true } },
      verifiedBy: { select: { id: true, fullName: true } },
    },
  },
  cashInspections: true,
  goodsInspections: true,
  evidence: { where: { isDeleted: false } },
  violations: true,
  incidents: true,
};

export const createInspection = asyncHandler(async (req, res) => {
  const payload = req.validated.body;

  // Enforce officer/district authorization on the target check post
  const checkPost = await assertCheckPostAccess(req.user, payload.checkPostId);

  let vehicleId = payload.vehicleId;
  let vehicleType = null;
  if (vehicleId) {
    const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new AppError('Referenced vehicle not found.', 404);
    vehicleType = vehicle.vehicleType;
  } else if (payload.vehicle) {
    const normalized = payload.vehicle.registrationNumber.replace(/\s+/g, '').toUpperCase();
    const resolvedCategory =
      payload.vehicle.vehicleCategory ||
      (payload.isGoodsVehicle ? 'GOODS' : 'PASSENGER');
    const vehicle = await prisma.vehicle.upsert({
      where: { registrationNumber: normalized },
      update: {
        vehicleCategory: resolvedCategory,
        vehicleType: payload.vehicle.vehicleType,
        ...(payload.vehicle.makeModel !== undefined
          ? { makeModel: payload.vehicle.makeModel || null }
          : {}),
        ...(payload.vehicle.color !== undefined
          ? { color: payload.vehicle.color || null }
          : {}),
      },
      create: {
        registrationNumber: normalized,
        vehicleCategory: resolvedCategory,
        vehicleType: payload.vehicle.vehicleType,
        makeModel: payload.vehicle.makeModel || null,
        color: payload.vehicle.color || null,
        ownerName: payload.vehicle.ownerName || null,
      },
    });
    vehicleId = vehicle.id;
    vehicleType = vehicle.vehicleType;
  }

  let driverId = payload.driverId || null;
  if (driverId) {
    const driver = await prisma.driver.findUnique({ where: { id: driverId } });
    if (!driver) throw new AppError('Referenced driver not found.', 404);
  } else if (payload.driver) {
    const createdDriver = await prisma.driver.create({
      data: {
        fullName: payload.driver.fullName,
        contactNumber: payload.driver.contactNumber || null,
        drivingLicenceRef: payload.driver.drivingLicenceRef || null,
        remarks: payload.driver.remarks || null,
      },
    });
    driverId = createdDriver.id;
  }

  const now = new Date();
  const inspectionDate = payload.inspectionDate ? new Date(payload.inspectionDate) : now;
  const inspectionTime =
    payload.inspectionTime ||
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  // Generate exact daily running reference number: [CP:2][VT:2]-[DDMM]-[Sequence:3]
  const ddmm = formatDDMM(inspectionDate);
  const startOfDay = new Date(inspectionDate);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(inspectionDate);
  endOfDay.setHours(23, 59, 59, 999);

  let inspection = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existingToday = await prisma.inspection.findMany({
      where: {
        checkPostId: checkPost.id,
        inspectionDate: { gte: startOfDay, lte: endOfDay },
      },
      select: { referenceNumber: true },
    });

    let maxSeq = 0;
    const suffixRegex = new RegExp(`-${ddmm}-(\\d+)$`);
    for (const row of existingToday) {
      const m = row.referenceNumber.match(suffixRegex);
      if (m) {
        const parsed = Number.parseInt(m[1], 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    }
    const nextSequence = Math.max(existingToday.length, maxSeq) + 1 + attempt;
    const referenceNumber = formatModule2InspectionRef({
      checkPostCode: checkPost.checkPostCode,
      vehicleType,
      date: inspectionDate,
      sequence: nextSequence,
    });

    try {
      inspection = await prisma.inspection.create({
        data: {
          referenceNumber,
          vehicleId,
          checkPostId: checkPost.id,
          officerId: req.user.id,
          driverId,
          passengerCount: payload.passengerCount ?? 0,
          passengerDetails: payload.passengerDetails || null,
          purposeOfTravel: payload.purposeOfTravel || null,
          destinationPlace: payload.destinationPlace || null,
          isGoodsVehicle: Boolean(payload.isGoodsVehicle),
          goodsDescription: payload.isGoodsVehicle
            ? payload.goodsDescription?.trim() || null
            : null,
          goodsQuantity: payload.isGoodsVehicle
            ? payload.goodsQuantity?.trim() || null
            : null,
          inspectionDate,
          inspectionTime,
          remarks: payload.remarks || null,
          inspectionStatus: payload.inspectionStatus || 'COMPLETED',
          violationStatus: payload.violationStatus || 'NONE',
          isSimulated: false,
        },
        include: INSPECTION_DETAIL_INCLUDE,
      });
      break;
    } catch (err) {
      if (err?.code === 'P2002' && attempt < 4) {
        continue;
      }
      throw err;
    }
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.INSPECTION_CREATED,
    entityType: 'Inspection',
    entityRef: inspection.referenceNumber,
    changes: {
      checkPostCode: checkPost.checkPostCode,
      vehicleRegistration: inspection.vehicle.registrationNumber,
      inspectionStatus: inspection.inspectionStatus,
    },
    req,
  });

  return sendSuccess(res, 'Inspection created successfully', { inspection }, 201);
});

export const updateInspection = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const payload = req.validated.body;

  const existing = await assertInspectionAccess(req.user, id);

  if (payload.driverId) {
    const driver = await prisma.driver.findUnique({ where: { id: payload.driverId } });
    if (!driver) throw new AppError('Referenced driver not found.', 404);
  }

  const updated = await prisma.inspection.update({
    where: { id },
    data: payload,
    include: INSPECTION_DETAIL_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.INSPECTION_UPDATED,
    entityType: 'Inspection',
    entityRef: existing.referenceNumber,
    changes: payload,
    req,
  });

  return sendSuccess(res, 'Inspection updated successfully', { inspection: updated });
});

export const getInspectionById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  await assertInspectionAccess(req.user, id);

  const inspection = await prisma.inspection.findUnique({
    where: { id },
    include: INSPECTION_DETAIL_INCLUDE,
  });

  return sendSuccess(res, 'Inspection retrieved successfully', { inspection });
});

export const listInspections = asyncHandler(async (req, res) => {
  const {
    search,
    referenceNumber,
    vehicleRegistration,
    vehicleType,
    driverName,
    checkPostId,
    districtId,
    officerId,
    inspectionStatus,
    violationStatus,
    date,
    startDate,
    endDate,
  } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const where = {};

  if (authorizedIds !== null) {
    where.checkPostId = { in: authorizedIds };
  }

  if (checkPostId) {
    if (authorizedIds !== null && !authorizedIds.includes(checkPostId)) {
      throw new AppError('Access denied for the requested check post.', 403);
    }
    where.checkPostId = checkPostId;
  }

  if (districtId) {
    where.checkPost = { districtId };
  }

  if (search) {
    const cleanReg = search.replace(/\s+/g, '').toUpperCase();
    where.OR = [
      { referenceNumber: { contains: search.trim().toUpperCase() } },
      { vehicle: { registrationNumber: { contains: cleanReg } } },
      { driver: { fullName: { contains: search.trim() } } },
    ];
  }

  if (referenceNumber) {
    where.referenceNumber = { contains: referenceNumber.toUpperCase() };
  }

  if (vehicleRegistration || vehicleType) {
    where.vehicle = {
      ...(where.vehicle || {}),
      ...(vehicleRegistration
        ? { registrationNumber: { contains: vehicleRegistration.replace(/\s+/g, '').toUpperCase() } }
        : {}),
      ...(vehicleType ? { vehicleType } : {}),
    };
  }

  if (driverName) {
    where.driver = { fullName: { contains: driverName.trim() } };
  }

  if (officerId) where.officerId = officerId;
  if (inspectionStatus) where.inspectionStatus = inspectionStatus;
  if (violationStatus) where.violationStatus = violationStatus;

  if (date) {
    const start = new Date(date);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setUTCHours(23, 59, 59, 999);
    where.inspectionDate = { gte: start, lte: end };
  } else if (startDate || endDate) {
    where.inspectionDate = {};
    if (startDate) where.inspectionDate.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setUTCHours(23, 59, 59, 999);
      where.inspectionDate.lte = end;
    }
  }

  const [inspections, total] = await Promise.all([
    prisma.inspection.findMany({
      where,
      include: INSPECTION_LIST_INCLUDE,
      orderBy: [{ inspectionDate: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.inspection.count({ where }),
  ]);

  return sendSuccess(res, 'Inspections retrieved successfully', {
    inspections,
    pagination: buildPaginationMeta(total, page, limit),
  });
});
