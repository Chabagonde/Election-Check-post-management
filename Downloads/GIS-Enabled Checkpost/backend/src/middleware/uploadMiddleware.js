import multer from 'multer';
import { env } from '../config/environment.js';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_EVIDENCE_MIME_TYPES,
} from '../utils/constants.js';
import { AppError } from '../utils/AppError.js';

// Memory storage lets us inspect magic bytes & compute SHA-256 BEFORE writing anything to disk.
const storage = multer.memoryStorage();

const createFileFilter = (allowedMimeTypes, label) => (_req, file, cb) => {
  if (!allowedMimeTypes.includes(file.mimetype)) {
    return cb(
      new AppError(
        `Unsupported ${label} file type (${file.mimetype}). Allowed types: ${allowedMimeTypes.join(', ')}`,
        400
      )
    );
  }
  return cb(null, true);
};

export const evidenceUpload = multer({
  storage,
  limits: {
    fileSize: env.maxEvidenceFileSizeBytes,
    files: 1,
    fields: 20,
  },
  fileFilter: createFileFilter(ALLOWED_EVIDENCE_MIME_TYPES, 'evidence image'),
});

export const documentUpload = multer({
  storage,
  limits: {
    fileSize: env.maxDocumentFileSizeBytes,
    files: 1,
    fields: 20,
  },
  fileFilter: createFileFilter(ALLOWED_DOCUMENT_MIME_TYPES, 'document'),
});
