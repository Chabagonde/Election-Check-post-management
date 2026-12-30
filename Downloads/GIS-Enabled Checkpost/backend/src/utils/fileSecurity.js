import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MIME_EXTENSION_MAP = Object.freeze({
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
});

export const sanitizeOriginalFilename = (filename) => {
  const base = path.basename(filename || 'upload');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'upload';
};

export const generateStoredFilename = (mimeType) => {
  const ext = MIME_EXTENSION_MAP[mimeType] || '.bin';
  return `${crypto.randomUUID()}${ext}`;
};

export const computeSha256 = (buffer) => {
  return crypto.createHash('sha256').update(buffer).digest('hex');
};

/**
 * Verifies file content matches expected magic bytes for allowed formats.
 * Returns the detected MIME type or null if unrecognized.
 */
export const detectMimeFromMagicBytes = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return 'image/webp';
  }

  // PDF: %PDF-
  const pdf = buffer.subarray(0, 5).toString('ascii');
  if (pdf === '%PDF-') {
    return 'application/pdf';
  }

  return null;
};

export const ensureDirectory = (dirPath) => {
  fs.mkdirSync(dirPath, { recursive: true });
};

/**
 * Resolves a stored filename within an allowed base directory and prevents path traversal.
 */
export const resolveSafeFilePath = (baseDir, storedFilename) => {
  if (!storedFilename || path.basename(storedFilename) !== storedFilename) {
    throw new Error('Invalid stored filename.');
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedPath = path.resolve(resolvedBase, storedFilename);
  if (!resolvedPath.startsWith(resolvedBase + path.sep)) {
    throw new Error('Attempted path traversal detected.');
  }
  return resolvedPath;
};

export const safeUnlink = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
};
