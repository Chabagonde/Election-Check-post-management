import { z } from 'zod';
import {
  idParamSchema,
  latitudeField,
  longitudeField,
  optionalDateString,
  paginationQueryFields,
} from './commonValidator.js';

export const uploadEvidenceSchema = {
  body: z
    .object({
      checkPostId: z.string().trim().min(1).max(64).optional(),
      inspectionId: z.string().trim().min(1).max(64).optional(),
      violationId: z.string().trim().min(1).max(64).optional(),
      incidentId: z.string().trim().min(1).max(64).optional(),
      latitude: latitudeField.optional(),
      longitude: longitudeField.optional(),
      captureTimestamp: optionalDateString,
      description: z.string().trim().max(500).optional(),
    })
    .refine(
      (data) => Boolean(data.inspectionId || data.violationId || data.incidentId),
      {
        message: 'Evidence must be linked to at least one inspectionId, violationId, or incidentId',
        path: ['inspectionId'],
      }
    ),
};

export const listEvidenceSchema = {
  query: z.object({
    checkPostId: z.string().trim().optional(),
    inspectionId: z.string().trim().optional(),
    violationId: z.string().trim().optional(),
    incidentId: z.string().trim().optional(),
    includeDeleted: z.enum(['true', 'false']).optional(),
    ...paginationQueryFields,
  }),
};

export const deleteEvidenceSchema = {
  params: idParamSchema,
  body: z.object({
    deletionReason: z.string().trim().min(10, 'Provide a retention deletion reason (min 10 chars)').max(500),
  }),
};
