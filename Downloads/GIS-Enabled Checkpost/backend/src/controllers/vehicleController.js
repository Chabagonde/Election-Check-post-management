import prisma from '../config/database.js';
import { getAuthorizedCheckPostIds } from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const normalizeRegNumber = (reg) => reg.replace(/\s+/g, '').toUpperCase();

export const createVehicle = asyncHandler(async (req, res) => {
  const { registrationNumber, vehicleCategory, vehicleType, makeModel, color, ownerName } =
    req.validated.body;

  const normalized = normalizeRegNumber(registrationNumber);

  const vehicle = await prisma.vehicle.create({
    data: {
      registrationNumber: normalized,
      vehicleCategory,
      vehicleType,
      makeModel: makeModel || null,
      color: color || null,
      ownerName: ownerName || null,
    },
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.VEHICLE_CREATED,
    entityType: 'Vehicle',
    entityRef: vehicle.registrationNumber,
    changes: { vehicleCategory, vehicleType },
    req,
  });

  return sendSuccess(res, 'Vehicle registered successfully', { vehicle }, 201);
});

export const listVehicles = asyncHandler(async (req, res) => {
  const { search, vehicleCategory, vehicleType } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const where = {};
  if (vehicleCategory) where.vehicleCategory = vehicleCategory;
  if (vehicleType) where.vehicleType = vehicleType;
  if (search) {
    where.registrationNumber = { contains: normalizeRegNumber(search) };
  }

  const [vehicles, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      include: { _count: { select: { inspections: true } } },
      orderBy: { updatedAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.vehicle.count({ where }),
  ]);

  return sendSuccess(res, 'Vehicles retrieved successfully', {
    vehicles,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getVehicleById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    include: { _count: { select: { inspections: true, goodsInspections: true } } },
  });
  if (!vehicle) throw new AppError('Vehicle not found.', 404);
  return sendSuccess(res, 'Vehicle retrieved successfully', { vehicle });
});

export const updateVehicle = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const payload = req.validated.body;

  const existing = await prisma.vehicle.findUnique({ where: { id } });
  if (!existing) throw new AppError('Vehicle not found.', 404);

  const updated = await prisma.vehicle.update({
    where: { id },
    data: payload,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.VEHICLE_UPDATED,
    entityType: 'Vehicle',
    entityRef: updated.registrationNumber,
    changes: payload,
    req,
  });

  return sendSuccess(res, 'Vehicle updated successfully', { vehicle: updated });
});

export const getVehicleInspectionHistory = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const vehicle = await prisma.vehicle.findUnique({ where: { id } });
  if (!vehicle) throw new AppError('Vehicle not found.', 404);

  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const cpFilter = authorizedIds === null ? {} : { checkPostId: { in: authorizedIds } };

  const inspections = await prisma.inspection.findMany({
    where: {
      vehicleId: id,
      ...cpFilter,
    },
    include: {
      checkPost: {
        select: {
          id: true,
          checkPostCode: true,
          name: true,
          district: { select: { id: true, code: true, name: true } },
        },
      },
      officer: { select: { id: true, fullName: true, badgeNumber: true } },
      driver: true,
      _count: {
        select: {
          violations: true,
          documentVerifications: true,
          cashInspections: true,
          goodsInspections: true,
          evidence: true,
        },
      },
    },
    orderBy: { inspectionDate: 'desc' },
  });

  return sendSuccess(res, 'Vehicle inspection history retrieved successfully', {
    vehicle,
    inspections,
  });
});
