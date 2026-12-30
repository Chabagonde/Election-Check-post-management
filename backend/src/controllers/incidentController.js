import prisma from '../config/database.js';
import {
  assertCheckPostAccess,
  getAuthorizedCheckPostIds,
} from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { createNotification, notifyOversightUsers } from '../services/notificationService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { generateIncidentRef } from '../utils/referenceGenerator.js';

const INCIDENT_INCLUDE = {
  checkPost: {
    select: {
      id: true,
      checkPostCode: true,
      name: true,
      district: { select: { id: true, code: true, name: true } },
    },
  },
  inspection: { select: { id: true, referenceNumber: true } },
  reportedBy: { select: { id: true, username: true, fullName: true, badgeNumber: true } },
  assignedTo: { select: { id: true, username: true, fullName: true, badgeNumber: true } },
  evidence: {
    where: { isDeleted: false },
    select: { id: true, referenceNumber: true, fileType: true, uploadTimestamp: true },
  },
};

export const createIncident = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    severity,
    checkPostId,
    inspectionId,
    occurredAt,
    evidenceIds,
  } = req.validated.body;

  const checkPost = await assertCheckPostAccess(req.user, checkPostId);

  if (inspectionId) {
    const inspection = await prisma.inspection.findUnique({ where: { id: inspectionId } });
    if (!inspection) throw new AppError('Linked inspection not found.', 404);
  }

  const incident = await prisma.incident.create({
    data: {
      referenceNumber: generateIncidentRef(),
      title,
      description,
      severity: severity || 'MEDIUM',
      status: 'REPORTED',
      checkPostId,
      inspectionId: inspectionId || null,
      reportedById: req.user.id,
      occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
    },
  });

  if (evidenceIds?.length) {
    await prisma.evidence.updateMany({
      where: { id: { in: evidenceIds }, checkPostId, isDeleted: false },
      data: { incidentId: incident.id },
    });
  }

  await notifyOversightUsers({
    districtId: checkPost.districtId,
    category: 'INCIDENT_ALERT',
    title: `${incident.severity} incident reported (${incident.referenceNumber})`,
    message: `${title} at ${checkPost.name}.`,
    entityType: 'Incident',
    entityRef: incident.referenceNumber,
    excludeUserId: req.user.id,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.INCIDENT_CREATED,
    entityType: 'Incident',
    entityRef: incident.referenceNumber,
    changes: { title, severity: incident.severity, checkPostCode: checkPost.checkPostCode },
    req,
  });

  const hydrated = await prisma.incident.findUnique({
    where: { id: incident.id },
    include: INCIDENT_INCLUDE,
  });

  return sendSuccess(res, 'Incident registered successfully', { incident: hydrated }, 201);
});

export const listIncidents = asyncHandler(async (req, res) => {
  const { severity, status, districtId, checkPostId, search, startDate, endDate } =
    req.validated.query;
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
  if (severity) where.severity = severity;
  if (status) where.status = status;

  if (search) {
    where.OR = [
      { referenceNumber: { contains: search.toUpperCase() } },
      { title: { contains: search } },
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

  const [incidents, total] = await Promise.all([
    prisma.incident.findMany({
      where,
      include: INCIDENT_INCLUDE,
      orderBy: { occurredAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.incident.count({ where }),
  ]);

  return sendSuccess(res, 'Incidents retrieved successfully', {
    incidents,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getIncidentById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const incident = await prisma.incident.findUnique({
    where: { id },
    include: INCIDENT_INCLUDE,
  });
  if (!incident) throw new AppError('Incident not found.', 404);
  await assertCheckPostAccess(req.user, incident.checkPostId);

  return sendSuccess(res, 'Incident retrieved successfully', { incident });
});

export const updateIncidentStatus = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { status, resolutionRemarks } = req.validated.body;

  const existing = await prisma.incident.findUnique({ where: { id } });
  if (!existing) throw new AppError('Incident not found.', 404);
  await assertCheckPostAccess(req.user, existing.checkPostId);

  const isClosing = status === 'RESOLVED' || status === 'CLOSED';

  const updated = await prisma.incident.update({
    where: { id },
    data: {
      status,
      ...(resolutionRemarks !== undefined ? { resolutionRemarks } : {}),
      resolvedAt: isClosing ? existing.resolvedAt || new Date() : null,
    },
    include: INCIDENT_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.INCIDENT_UPDATED,
    entityType: 'Incident',
    entityRef: existing.referenceNumber,
    changes: { previousStatus: existing.status, newStatus: status, resolutionRemarks },
    req,
  });

  return sendSuccess(res, 'Incident status updated successfully', { incident: updated });
});

export const assignIncident = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { assignedToId, remarks } = req.validated.body;

  const existing = await prisma.incident.findUnique({ where: { id } });
  if (!existing) throw new AppError('Incident not found.', 404);
  await assertCheckPostAccess(req.user, existing.checkPostId);

  const assignee = await prisma.user.findUnique({
    where: { id: assignedToId },
    include: { role: true },
  });
  if (!assignee || !assignee.isActive) {
    throw new AppError('Active assignee user not found.', 404);
  }

  const updated = await prisma.incident.update({
    where: { id },
    data: {
      assignedToId,
      status: existing.status === 'REPORTED' ? 'UNDER_REVIEW' : existing.status,
      ...(remarks ? { resolutionRemarks: remarks } : {}),
    },
    include: INCIDENT_INCLUDE,
  });

  await createNotification({
    userId: assignee.id,
    category: 'INCIDENT_ALERT',
    title: `Incident assigned for review: ${existing.referenceNumber}`,
    message: `You have been assigned to review incident "${existing.title}".`,
    entityType: 'Incident',
    entityRef: existing.referenceNumber,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.INCIDENT_ASSIGNED,
    entityType: 'Incident',
    entityRef: existing.referenceNumber,
    changes: { assignedToUsername: assignee.username, remarks: remarks || null },
    req,
  });

  return sendSuccess(res, 'Incident assigned for review successfully', { incident: updated });
});

export const linkIncidentEvidence = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { evidenceIds } = req.validated.body;

  const existing = await prisma.incident.findUnique({ where: { id } });
  if (!existing) throw new AppError('Incident not found.', 404);
  await assertCheckPostAccess(req.user, existing.checkPostId);

  const result = await prisma.evidence.updateMany({
    where: {
      id: { in: evidenceIds },
      checkPostId: existing.checkPostId,
      isDeleted: false,
    },
    data: { incidentId: id },
  });

  const updated = await prisma.incident.findUnique({
    where: { id },
    include: INCIDENT_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.INCIDENT_UPDATED,
    entityType: 'Incident',
    entityRef: existing.referenceNumber,
    changes: { linkedEvidenceCount: result.count, evidenceIds },
    req,
  });

  return sendSuccess(res, 'Evidence linked to incident successfully', {
    linkedCount: result.count,
    incident: updated,
  });
});
