import { z } from 'zod';
import { REVIEW_STATUSES } from '../utils/constants.js';
import {
  dateRangeQueryFields,
  idParamSchema,
  optionalDateString,
  paginationQueryFields,
} from './commonValidator.js';

export const createCashInspectionSchema = {
  body: z.object({
    inspectionId: z.string().trim().min(1).max(64),
    declaredAmount: z.coerce.number().finite().min(0),
    inspectedAmount: z.coerce.number().finite().min(0),
    currency: z.string().trim().min(3).max(5).optional(),
    inspectedAt: optionalDateString,
    remarks: z.string().trim().max(1000).optional().nullable(),
    reviewStatus: z.enum(REVIEW_STATUSES).optional(),
  }),
};

export const updateCashInspectionSchema = {
  params: idParamSchema,
  body: z
    .object({
      declaredAmount: z.coerce.number().finite().min(0).optional(),
      inspectedAmount: z.coerce.number().finite().min(0).optional(),
      remarks: z.string().trim().max(1000).optional().nullable(),
      reviewStatus: z.enum(REVIEW_STATUSES).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const listCashInspectionsSchema = {
  query: z.object({
    inspectionId: z.string().trim().optional(),
    checkPostId: z.string().trim().optional(),
    districtId: z.string().trim().optional(),
    hasDiscrepancy: z.enum(['true', 'false']).optional(),
    reviewStatus: z.enum(REVIEW_STATUSES).optional(),
    ...dateRangeQueryFields,
    ...paginationQueryFields,
  }),
};

export const createGoodsInspectionSchema = {
  body: z.object({
    inspectionId: z.string().trim().min(1).max(64),
    vehicleId: z.string().trim().min(1).max(64).optional(),
    goodsDescription: z.string().trim().min(3).max(500),
    quantity: z.coerce.number().finite().positive(),
    unit: z.string().trim().min(1).max(30).optional(),
    estimatedValue: z.coerce.number().finite().min(0),
    hasDiscrepancy: z.boolean().optional(),
    remarks: z.string().trim().max(1000).optional().nullable(),
    reviewStatus: z.enum(REVIEW_STATUSES).optional(),
  }),
};

export const updateGoodsInspectionSchema = {
  params: idParamSchema,
  body: z
    .object({
      goodsDescription: z.string().trim().min(3).max(500).optional(),
      quantity: z.coerce.number().finite().positive().optional(),
      unit: z.string().trim().min(1).max(30).optional(),
      estimatedValue: z.coerce.number().finite().min(0).optional(),
      hasDiscrepancy: z.boolean().optional(),
      remarks: z.string().trim().max(1000).optional().nullable(),
      reviewStatus: z.enum(REVIEW_STATUSES).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const listGoodsInspectionsSchema = {
  query: z.object({
    inspectionId: z.string().trim().optional(),
    vehicleId: z.string().trim().optional(),
    checkPostId: z.string().trim().optional(),
    districtId: z.string().trim().optional(),
    hasDiscrepancy: z.enum(['true', 'false']).optional(),
    reviewStatus: z.enum(REVIEW_STATUSES).optional(),
    ...dateRangeQueryFields,
    ...paginationQueryFields,
  }),
};
