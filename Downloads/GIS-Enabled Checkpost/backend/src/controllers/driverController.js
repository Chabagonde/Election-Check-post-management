import prisma from '../config/database.js';
import {
  assertInspectionAccess,
  getAuthorizedCheckPostIds,
} from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const addDriver = asyncHandler(async (req, res) => {
  const { inspectionId, fullName, contactNumber, drivingLicenceRef, remarks } =
    req.validated.body;

  let inspection = null;
  if (inspectionId) {
    inspection = await assertInspectionAccess(req.user, inspectionId);
  }

  const driver = await prisma.driver.create({
    data: {
      fullName,
      contactNumber: contactNumber || null,
      drivingLicenceRef: drivingLicenceRef || null,
      remarks: remarks || null,
    },
  });

  if (inspection) {
    await prisma.inspection.update({
      where: { id: inspection.id },
      data: { driverId: driver.id },
    });
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.DRIVER_ADDED,
    entityType: 'Driver',
    entityRef: driver.id,
    changes: { inspectionRef: inspection?.referenceNumber || null, fullName },
    req,
  });

  return sendSuccess(res, 'Driver recorded successfully', { driver }, 201);
});

export const updateDriver = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const payload = req.validated.body;

  const existing = await prisma.driver.findUnique({ where: { id } });
  if (!existing) throw new AppError('Driver not found.', 404);

  const updated = await prisma.driver.update({
    where: { id },
    data: payload,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.DRIVER_UPDATED,
    entityType: 'Driver',
    entityRef: updated.id,
    changes: payload,
    req,
  });

  return sendSuccess(res, 'Driver updated successfully', { driver: updated });
});

export const getDriverById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const authorizedIds = await getAuthorizedCheckPostIds(req.user);

  const driver = await prisma.driver.findUnique({
    where: { id },
    include: {
      inspections: {
        where: authorizedIds === null ? {} : { checkPostId: { in: authorizedIds } },
        select: {
          id: true,
          referenceNumber: true,
          inspectionDate: true,
          checkPostId: true,
          vehicle: { select: { registrationNumber: true } },
        },
        orderBy: { inspectionDate: 'desc' },
      },
    },
  });

  if (!driver) throw new AppError('Driver not found.', 404);
  return sendSuccess(res, 'Driver retrieved successfully', { driver });
});

export const listDrivers = asyncHandler(async (req, res) => {
  const { search, inspectionId } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const where = {};
  if (inspectionId) {
    await assertInspectionAccess(req.user, inspectionId);
    where.inspections = { some: { id: inspectionId } };
  }
  if (search) {
    where.OR = [
      { fullName: { contains: search } },
      { drivingLicenceRef: { contains: search } },
    ];
  }

  const [drivers, total] = await Promise.all([
    prisma.driver.findMany({
      where,
      include: { _count: { select: { inspections: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.driver.count({ where }),
  ]);

  return sendSuccess(res, 'Drivers retrieved successfully', {
    drivers,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const addPassenger = asyncHandler(async (req, res) => {
  const { inspectionId, fullName, contactReference, roleLabel, remarks } =
    req.validated.body;

  const inspection = await assertInspectionAccess(req.user, inspectionId);

  const passenger = await prisma.passenger.create({
    data: {
      inspectionId: inspection.id,
      fullName,
      contactReference: contactReference || null,
      roleLabel: roleLabel || 'CO_PASSENGER',
      remarks: remarks || null,
    },
  });

  // Keep passengerCount in sync if recorded rows exceed manual count
  const totalPassengers = await prisma.passenger.count({
    where: { inspectionId: inspection.id },
  });
  if (totalPassengers > inspection.passengerCount) {
    await prisma.inspection.update({
      where: { id: inspection.id },
      data: { passengerCount: totalPassengers },
    });
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.PASSENGER_ADDED,
    entityType: 'Passenger',
    entityRef: passenger.id,
    changes: { inspectionRef: inspection.referenceNumber, fullName, roleLabel: passenger.roleLabel },
    req,
  });

  return sendSuccess(res, 'Passenger added to inspection successfully', { passenger }, 201);
});

export const getPassengerById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const passenger = await prisma.passenger.findUnique({
    where: { id },
    include: {
      inspection: { select: { id: true, referenceNumber: true, checkPostId: true } },
    },
  });
  if (!passenger) throw new AppError('Passenger not found.', 404);

  await assertInspectionAccess(req.user, passenger.inspectionId);
  return sendSuccess(res, 'Passenger retrieved successfully', { passenger });
});

export const listPassengers = asyncHandler(async (req, res) => {
  const { inspectionId, search } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const where = {};
  if (inspectionId) {
    await assertInspectionAccess(req.user, inspectionId);
    where.inspectionId = inspectionId;
  } else {
    const authorizedIds = await getAuthorizedCheckPostIds(req.user);
    if (authorizedIds !== null) {
      where.inspection = { checkPostId: { in: authorizedIds } };
    }
  }

  if (search) {
    where.fullName = { contains: search };
  }

  const [passengers, total] = await Promise.all([
    prisma.passenger.findMany({
      where,
      include: {
        inspection: { select: { id: true, referenceNumber: true, checkPostId: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.passenger.count({ where }),
  ]);

  return sendSuccess(res, 'Passengers retrieved successfully', {
    passengers,
    pagination: buildPaginationMeta(total, page, limit),
  });
});
