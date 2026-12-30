import fs from 'node:fs';
import prisma from '../config/database.js';
import { env } from '../config/environment.js';
import {
  assertInspectionAccess,
  getAuthorizedCheckPostIds,
} from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { notifyOversightUsers } from '../services/notificationService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  AUDIT_ACTIONS,
} from '../utils/constants.js';
import {
  computeSha256,
  detectMimeFromMagicBytes,
  ensureDirectory,
  generateStoredFilename,
  resolveSafeFilePath,
  sanitizeOriginalFilename,
} from '../utils/fileSecurity.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const EXTERNAL_AUTH_DISCLAIMER =
  'Uploaded document is not automatically authenticated. Verification status reflects authorized officer review only; external verification must be integrated separately.';

const DOC_INCLUDE = {
  inspection: {
    select: {
      id: true,
      referenceNumber: true,
      checkPostId: true,
      vehicle: { select: { registrationNumber: true } },
    },
  },
  submittedBy: { select: { id: true, username: true, fullName: true } },
  verifiedBy: { select: { id: true, username: true, fullName: true } },
};

export const submitDocument = asyncHandler(async (req, res) => {
  const {
    inspectionId,
    category,
    documentNumberRef,
    issuerName,
    expiryDate,
    status,
    verificationRemarks,
  } = req.validated.body;

  const inspection = await assertInspectionAccess(req.user, inspectionId);
  const resolvedStatus = status || 'PENDING';
  const isReviewed = resolvedStatus !== 'PENDING';

  let fileMeta = {};
  if (req.file) {
    const detectedMime = detectMimeFromMagicBytes(req.file.buffer);
    if (!detectedMime || !ALLOWED_DOCUMENT_MIME_TYPES.includes(detectedMime)) {
      throw new AppError(
        'File content signature does not match an allowed document format (PDF, JPG, PNG, WebP).',
        400
      );
    }

    ensureDirectory(env.documentUploadDir);
    const storedFilename = generateStoredFilename(detectedMime);
    const targetPath = resolveSafeFilePath(env.documentUploadDir, storedFilename);
    fs.writeFileSync(targetPath, req.file.buffer);

    fileMeta = {
      originalFilename: sanitizeOriginalFilename(req.file.originalname),
      storedFilename,
      mimeType: detectedMime,
      fileSize: req.file.size,
      sha256Hash: computeSha256(req.file.buffer),
    };
  }

  const document = await prisma.documentVerification.create({
    data: {
      inspectionId: inspection.id,
      category,
      documentNumberRef: documentNumberRef || null,
      issuerName: issuerName || null,
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      status: resolvedStatus,
      verificationRemarks: verificationRemarks || null,
      externalVerificationNote: EXTERNAL_AUTH_DISCLAIMER,
      submittedById: req.user.id,
      ...(isReviewed ? { verifiedById: req.user.id, verifiedAt: new Date() } : {}),
      ...fileMeta,
    },
    include: DOC_INCLUDE,
  });

  if (resolvedStatus === 'PENDING' || ['EXPIRED', 'MISSING', 'INCONSISTENT'].includes(resolvedStatus)) {
    await notifyOversightUsers({
      districtId: inspection.checkPost.districtId,
      category: resolvedStatus === 'PENDING' ? 'DOCUMENT_PENDING' : 'VIOLATION_ALERT',
      title: `Document ${resolvedStatus}: ${category}`,
      message: `Document ${category} (${resolvedStatus}) recorded for inspection ${inspection.referenceNumber}.`,
      entityType: 'DocumentVerification',
      entityRef: document.id,
      excludeUserId: req.user.id,
    });
  }

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.DOCUMENT_SUBMITTED,
    entityType: 'DocumentVerification',
    entityRef: document.id,
    changes: {
      inspectionRef: inspection.referenceNumber,
      category,
      status: resolvedStatus,
      hasFile: Boolean(req.file),
    },
    req,
  });

  return sendSuccess(res, 'Document submitted for verification', { document }, 201);
});

export const verifyDocument = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { status, verificationRemarks } = req.validated.body;

  const existing = await prisma.documentVerification.findUnique({
    where: { id },
    include: { inspection: true },
  });
  if (!existing) throw new AppError('Document verification record not found.', 404);

  await assertInspectionAccess(req.user, existing.inspectionId);

  const updated = await prisma.documentVerification.update({
    where: { id },
    data: {
      status,
      verificationRemarks: verificationRemarks ?? existing.verificationRemarks,
      verifiedById: req.user.id,
      verifiedAt: new Date(),
      externalVerificationNote: EXTERNAL_AUTH_DISCLAIMER,
    },
    include: DOC_INCLUDE,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.DOCUMENT_VERIFIED,
    entityType: 'DocumentVerification',
    entityRef: updated.id,
    changes: {
      inspectionRef: existing.inspection.referenceNumber,
      previousStatus: existing.status,
      newStatus: status,
      verificationRemarks: verificationRemarks || null,
    },
    req,
  });

  return sendSuccess(
    res,
    'Document verification status updated successfully',
    { document: updated }
  );
});

export const listDocuments = asyncHandler(async (req, res) => {
  const { inspectionId, category, status } = req.validated.query;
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

  if (category) where.category = category;
  if (status) where.status = status;

  const [documents, total] = await Promise.all([
    prisma.documentVerification.findMany({
      where,
      include: DOC_INCLUDE,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.documentVerification.count({ where }),
  ]);

  return sendSuccess(res, 'Document verification records retrieved successfully', {
    documents,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const getDocumentById = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const document = await prisma.documentVerification.findUnique({
    where: { id },
    include: DOC_INCLUDE,
  });
  if (!document) throw new AppError('Document verification record not found.', 404);

  await assertInspectionAccess(req.user, document.inspectionId);
  return sendSuccess(res, 'Document verification record retrieved successfully', {
    document,
  });
});

export const downloadDocumentFile = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const document = await prisma.documentVerification.findUnique({
    where: { id },
  });
  if (!document) throw new AppError('Document record not found.', 404);

  await assertInspectionAccess(req.user, document.inspectionId);

  if (!document.storedFilename) {
    throw new AppError('No file is attached to this document record.', 404);
  }

  const filePath = resolveSafeFilePath(env.documentUploadDir, document.storedFilename);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Stored document file is unavailable.', 404);
  }

  res.setHeader('Content-Type', document.mimeType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${sanitizeOriginalFilename(document.originalFilename)}"`
  );
  return res.sendFile(filePath);
});
