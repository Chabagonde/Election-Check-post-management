import { z } from 'zod';
import { DOCUMENT_CATEGORIES, DOCUMENT_STATUSES } from '../utils/constants.js';
import {
  idParamSchema,
  optionalDateString,
  paginationQueryFields,
} from './commonValidator.js';

export const submitDocumentSchema = {
  body: z.object({
    inspectionId: z.string().trim().min(1).max(64),
    category: z.enum(DOCUMENT_CATEGORIES),
    documentNumberRef: z.string().trim().max(120).optional().nullable(),
    issuerName: z.string().trim().max(160).optional().nullable(),
    expiryDate: optionalDateString,
    status: z.enum(DOCUMENT_STATUSES).optional(),
    verificationRemarks: z.string().trim().max(1000).optional().nullable(),
  }),
};

export const verifyDocumentSchema = {
  params: idParamSchema,
  body: z.object({
    status: z.enum(DOCUMENT_STATUSES),
    verificationRemarks: z.string().trim().max(1000).optional().nullable(),
  }),
};

export const listDocumentsSchema = {
  query: z.object({
    inspectionId: z.string().trim().optional(),
    category: z.enum(DOCUMENT_CATEGORIES).optional(),
    status: z.enum(DOCUMENT_STATUSES).optional(),
    ...paginationQueryFields,
  }),
};
