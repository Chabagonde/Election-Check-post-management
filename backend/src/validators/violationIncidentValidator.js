import { z } from 'zod';
import {
  INCIDENT_STATUSES,
  SEVERITY_LEVELS,
  VIOLATION_CATEGORIES,
  VIOLATION_STATUSES,
} from '../utils/constants.js';
import {
  dateRangeQueryFields,
  idParamSchema,
  optionalDateString,
  paginationQueryFields,
} from './commonValidator.js';

export const createViolationSchema = {
  body: z.object({
    category: z.enum(VIOLATION_CATEGORIES),
    description: z.string().trim().min(5).max(1000),
    inspectionId: z.string().trim().min(1).max(64),
    vehicleRegistration: z.string().trim().min(4).max(20).optional(),
    occurredAt: optionalDateString,
    severity: z.enum(SEVERITY_LEVELS).optional(),
    evidenceIds: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
  }),
};

export const updateViolationSchema = {
  params: idParamSchema,
  body: z
    .object({
      status: z.enum(VIOLATION_STATUSES).optional(),
      severity: z.enum(SEVERITY_LEVELS).optional(),
      description: z.string().trim().min(5).max(1000).optional(),
      resolutionRemarks: z.string().trim().max(1000).optional().nullable(),
      evidenceIds: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const listViolationsSchema = {
  query: z.object({
    search: z.string().trim().max(100).optional(),
    districtId: z.string().trim().optional(),
    checkPostId: z.string().trim().optional(),
    inspectionId: z.string().trim().optional(),
    category: z.enum(VIOLATION_CATEGORIES).optional(),
    severity: z.enum(SEVERITY_LEVELS).optional(),
    status: z.enum(VIOLATION_STATUSES).optional(),
    ...dateRangeQueryFields,
    ...paginationQueryFields,
  }),
};

export const createIncidentSchema = {
  body: z.object({
    title: z.string().trim().min(4).max(160),
    description: z.string().trim().min(5).max(1500),
    severity: z.enum(SEVERITY_LEVELS).optional(),
    checkPostId: z.string().trim().min(1).max(64),
    inspectionId: z.string().trim().min(1).max(64).optional().nullable(),
    occurredAt: optionalDateString,
    evidenceIds: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
  }),
};

export const updateIncidentStatusSchema = {
  params: idParamSchema,
  body: z.object({
    status: z.enum(INCIDENT_STATUSES),
    resolutionRemarks: z.string().trim().max(1000).optional().nullable(),
  }),
};

export const assignIncidentSchema = {
  params: idParamSchema,
  body: z.object({
    assignedToId: z.string().trim().min(1).max(64),
    remarks: z.string().trim().max(500).optional(),
  }),
};

export const linkIncidentEvidenceSchema = {
  params: idParamSchema,
  body: z.object({
    evidenceIds: z.array(z.string().trim().min(1).max(64)).min(1).max(20),
  }),
};

export const listIncidentsSchema = {
  query: z.object({
    severity: z.enum(SEVERITY_LEVELS).optional(),
    status: z.enum(INCIDENT_STATUSES).optional(),
    districtId: z.string().trim().optional(),
    checkPostId: z.string().trim().optional(),
    search: z.string().trim().max(100).optional(),
    ...dateRangeQueryFields,
    ...paginationQueryFields,
  }),
};
