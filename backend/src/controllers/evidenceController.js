import fs from 'node:fs';
import prisma from '../config/database.js';
import { env } from '../config/environment.js';
import {
  assertCheckPostAccess,
  getAuthorizedCheckPostIds,
} from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  AUDIT_ACTIONS,
  ROLES,
} from '../utils/constants.js';
import {
  computeSha256,
  detectMimeFromMagicBytes,
  ensureDirectory,
  generateStoredFilename,
  resolveSafeFilePath,
  safeUnlink,
  sanitizeOriginalFilename,
} from '../utils/fileSecurity.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import {
  formatDDMM,
  resolveCheckPostCode2,
} from '../utils/referenceGenerator.js';

const EVIDENCE_INCLUDE = {
  checkPost: {
    select: {
      id: true,
      checkPostCode: true,
      name: true,
      districtId: true,
    },
  },
  inspection: {
    select: {
      id: true,
      referenceNumber: true,
      vehicle: { select: { registrationNumber: true } },
    },
  },
  violation: { select: { id: true, referenceNumber: true } },
  incident: { select: { id: true, referenceNumber: true } },
  uploadedBy: { select: { id: true, username: true, fullName: true, badgeNumber: true } },
  deletedBy: { select: { id: true, username: true, fullName: true } },
};

export const uploadEvidence = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('An evidence image file (field name: "file") is required.', 400);
  }

  const {
    checkPostId: suppliedCheckPostId,
    inspectionId,
    violationId,
    incidentId,
    latitude,
    longitude,
    captureTimestamp,
    description,
  } = req.validated.body;

  // Magic-byte validation to ensure file content actually matches JPG/PNG/WebP
  const detectedMime = detectMimeFromMagicBytes(req.file.buffer);
  if (!detectedMime || !ALLOWED_EVIDENCE_MIME_TYPES.includes(detectedMime)) {
    throw new AppError(
      'File content signature does not match an allowed image format (JPG, JPEG, PNG, WebP).',
      400
    );
  }

  // Resolve and verify linked entities and check post authorization
  let resolvedCheckPostId = suppliedCheckPostId || null;

  if (inspectionId) {
    const inspection = await prisma.inspection.findUnique({ where: { id: inspectionId } });
    if (!inspection) throw new AppError('Linked inspection not found.', 404);
    resolvedCheckPostId = resolvedCheckPostId || inspection.checkPostId;
  }

  if (violationId) {
    const violation = await prisma.violation.findUnique({ where: { id: violationId } });
    if (!violation) throw new AppError('Linked violation not found.', 404);
    resolvedCheckPostId = resolvedCheckPostId || violation.checkPostId;
  }

  if (incidentId) {
    const incident = await prisma.incident.findUnique({ where: { id: incidentId } });
    if (!incident) throw new AppError('Linked incident not found.', 404);
    resolvedCheckPostId = resolvedCheckPostId || incident.checkPostId;
  }

  if (!resolvedCheckPostId) {
    throw new AppError('Unable to determine check post for this evidence record.', 400);
  }

  const targetCheckPost = await assertCheckPostAccess(req.user, resolvedCheckPostId);

  ensureDirectory(env.evidenceUploadDir);
  const storedFilename = generateStoredFilename(detectedMime);
  const targetPath = resolveSafeFilePath(env.evidenceUploadDir, storedFilename);
  const sha256Hash = computeSha256(req.file.buffer);
  const originalFilename = sanitizeOriginalFilename(req.file.originalname);

  fs.writeFileSync(targetPath, req.file.buffer);

  const now = new Date();
  const cp2 = resolveCheckPostCode2(targetCheckPost.checkPostCode);
  const ddmm = formatDDMM(now);
  const prefix = `EVD-${cp2}-${ddmm}`;

  let evidence = null;
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existingRows = await prisma.evidence.findMany({
        where: { referenceNumber: { startsWith: `${prefix}-` } },
        select: { referenceNumber: true },
      });
      let maxSeq = 0;
      const re = new RegExp(`^${prefix}-(\\d+)$`);
      for (const r of existingRows) {
        const m = r.referenceNumber.match(re);
        if (m) {
          const n = Number.parseInt(m[1], 10);
          if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
        }
      }
      const nextSeq = String(Math.max(existingRows.length, maxSeq) + 1 + attempt).padStart(3, '0');
      const referenceNumber = `${prefix}-${nextSeq}`;

      try {
        evidence = await prisma.evidence.create({
          data: {
            referenceNumber,
            originalFilename,
            storedFilename,
            fileType: detectedMime,
            fileSize: req.file.size,
            sha256Hash,
            inspectionId: inspectionId || null,
            violationId: violationId || null,
            incidentId: incidentId || null,
            checkPostId: resolvedCheckPostId,
            submittedLatitude: latitude !== undefined ? latitude : null,
            submittedLongitude: longitude !== undefined ? longitude : null,
            metadataTrustLabel: 'CLIENT_SUBMITTED_UNVERIFIED',
            uploadedById: req.user.id,
            submittedCaptureTimestamp: captureTimestamp ? new Date(captureTimestamp) : null,
            uploadTimestamp: now,
            description: description || null,
          },
          include: EVIDENCE_INCLUDE,
        });
        break;
      } catch (innerErr) {
        if (innerErr?.code === 'P2002' && attempt < 4) continue;
        throw innerErr;
      }
    }
  } catch (err) {
    safeUnlink(targetPath);
    throw err;
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.EVIDENCE_UPLOADED,
    entityType: 'Evidence',
    entityRef: evidence.referenceNumber,
    changes: {
      fileType: detectedMime,
      fileSize: req.file.size,
      sha256Hash,
      checkPostId: resolvedCheckPostId,
      inspectionId: inspectionId || null,
      violationId: violationId || null,
      incidentId: incidentId || null,
      metadataTrustLabel: 'CLIENT_SUBMITTED_UNVERIFIED',
    },
    req,
  });

  return sendSuccess(
    res,
    'Evidence uploaded successfully. Coordinates and capture timestamp are recorded as client-submitted metadata.',
    { evidence },
    201
  );
});

export const listEvidence = asyncHandler(async (req, res) => {
  const { checkPostId, inspectionId, violationId, incidentId, includeDeleted } =
    req.validated.query;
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

  if (inspectionId) where.inspectionId = inspectionId;
  if (violationId) where.violationId = violationId;
  if (incidentId) where.incidentId = incidentId;

  // Only SENIOR_ADMIN can view retention-deleted evidence metadata
  if (includeDeleted === 'true' && req.user.role === ROLES.SENIOR_ADMIN) {
    // do not filter isDeleted
  } else {
    where.isDeleted = false;
  }

  const [evidenceList, total] = await Promise.all([
    prisma.evidence.findMany({
      where,
      include: EVIDENCE_INCLUDE,
      orderBy: { uploadTimestamp: 'desc' },
      skip,
      take: limit,
    }),
    prisma.evidence.count({ where }),
  ]);

  return sendSuccess(res, 'Evidence records retrieved successfully', {
    evidence: evidenceList,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getEvidenceById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const evidence = await prisma.evidence.findUnique({
    where: { id },
    include: EVIDENCE_INCLUDE,
  });
  if (!evidence) throw new AppError('Evidence record not found.', 404);
  if (evidence.isDeleted && req.user.role !== ROLES.SENIOR_ADMIN) {
    throw new AppError('Evidence record is no longer available.', 404);
  }

  await assertCheckPostAccess(req.user, evidence.checkPostId);

  return sendSuccess(res, 'Evidence metadata retrieved successfully', { evidence });
});

export const downloadEvidenceFile = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const evidence = await prisma.evidence.findUnique({ where: { id } });
  if (!evidence || evidence.isDeleted) {
    throw new AppError('Evidence file not found.', 404);
  }

  await assertCheckPostAccess(req.user, evidence.checkPostId);

  const filePath = resolveSafeFilePath(env.evidenceUploadDir, evidence.storedFilename);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Stored evidence file is missing on server.', 404);
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.EVIDENCE_ACCESSED,
    entityType: 'Evidence',
    entityRef: evidence.referenceNumber,
    changes: { accessType: 'FILE_DOWNLOAD' },
    req,
  });

  res.setHeader('Content-Type', evidence.fileType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${sanitizeOriginalFilename(evidence.originalFilename)}"`
  );
  return res.sendFile(filePath);
});

/**
 * Authorized retention procedure (SENIOR_ADMIN only).
 * Soft-deletes metadata (preserving audit chain) and removes physical file from disk.
 */
export const deleteEvidenceRetention = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { deletionReason } = req.validated.body;

  const evidence = await prisma.evidence.findUnique({ where: { id } });
  if (!evidence) throw new AppError('Evidence record not found.', 404);
  if (evidence.isDeleted) {
    throw new AppError('Evidence has already been purged under retention policy.', 400);
  }

  const filePath = resolveSafeFilePath(env.evidenceUploadDir, evidence.storedFilename);
  safeUnlink(filePath);

  const updated = await prisma.evidence.update({
    where: { id },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
      deletedById: req.user.id,
      deletionReason,
    },
    include: EVIDENCE_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.EVIDENCE_DELETED_RETENTION,
    entityType: 'Evidence',
    entityRef: evidence.referenceNumber,
    changes: { deletionReason, sha256Hash: evidence.sha256Hash },
    req,
  });

  return sendSuccess(
    res,
    'Evidence purged via authorized retention procedure. Audit trail preserved.',
    { evidence: updated }
  );
});
