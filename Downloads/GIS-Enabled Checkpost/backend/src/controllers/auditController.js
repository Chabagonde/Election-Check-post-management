import prisma from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { userId, action, entityType, entityRef, correlationId, startDate, endDate } =
    req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const where = {};
  if (userId) where.userId = userId;
  if (action) where.action = action;
  if (entityType) where.entityType = entityType;
  if (entityRef) where.entityRef = entityRef;
  if (correlationId) where.correlationId = correlationId;

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setUTCHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            role: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return sendSuccess(res, 'Audit logs retrieved successfully', {
    auditLogs: logs.map((log) => ({
      ...log,
      changes: log.changesJson ? JSON.parse(log.changesJson) : null,
      changesJson: undefined,
    })),
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getAuditLogById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const log = await prisma.auditLog.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          role: { select: { name: true } },
        },
      },
    },
  });

  if (!log) throw new AppError('Audit log entry not found.', 404);

  return sendSuccess(res, 'Audit log entry retrieved successfully', {
    auditLog: {
      ...log,
      changes: log.changesJson ? JSON.parse(log.changesJson) : null,
      changesJson: undefined,
    },
  });
});
