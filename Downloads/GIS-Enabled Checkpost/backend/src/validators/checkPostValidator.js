import { z } from 'zod';
import { CHECK_POST_STATUSES, SHIFT_LABELS } from '../utils/constants.js';
import {
  idParamSchema,
  latitudeField,
  longitudeField,
  paginationQueryFields,
} from './commonValidator.js';

const checkPostStatusValues = Object.values(CHECK_POST_STATUSES);

export const createDistrictSchema = {
  body: z.object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(20)
      .regex(/^[A-Z0-9-]+$/, 'Code must be uppercase alphanumeric with hyphens'),
    name: z.string().trim().min(2).max(100),
    stateName: z.string().trim().min(2).max(100).optional(),
  }),
};

export const createCheckPostSchema = {
  body: z.object({
    checkPostCode: z
      .string()
      .trim()
      .min(2)
      .max(30)
      .regex(/^[A-Z0-9-]+$/, 'Check post code must be uppercase alphanumeric with hyphens')
      .optional(),
    name: z.string().trim().min(3).max(120),
    districtId: z.string().trim().min(1).max(64),
    locationDescription: z.string().trim().min(5).max(300),
    latitude: latitudeField,
    longitude: longitudeField,
    operationalStatus: z.enum(checkPostStatusValues).optional(),
  }),
};

export const updateCheckPostSchema = {
  params: idParamSchema,
  body: z
    .object({
      name: z.string().trim().min(3).max(120).optional(),
      districtId: z.string().trim().min(1).max(64).optional(),
      locationDescription: z.string().trim().min(5).max(300).optional(),
      latitude: latitudeField.optional(),
      longitude: longitudeField.optional(),
      operationalStatus: z.enum(checkPostStatusValues).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const updateCheckPostStatusSchema = {
  params: idParamSchema,
  body: z.object({
    operationalStatus: z.enum(checkPostStatusValues),
  }),
};

export const listCheckPostsSchema = {
  query: z.object({
    districtId: z.string().trim().optional(),
    status: z.enum(checkPostStatusValues).optional(),
    search: z.string().trim().max(100).optional(),
    ...paginationQueryFields,
  }),
};

export const assignOfficerSchema = {
  params: idParamSchema,
  body: z.object({
    officerId: z.string().trim().min(1).max(64),
    shiftLabel: z.enum(SHIFT_LABELS).optional(),
    remarks: z.string().trim().max(300).optional(),
  }),
};

export const removeOfficerAssignmentSchema = {
  params: z.object({
    id: z.string().trim().min(1).max(64),
    assignmentId: z.string().trim().min(1).max(64),
  }),
};
