import { z } from 'zod';
import { NOTIFICATION_CATEGORIES } from '../utils/constants.js';
import {
  dateRangeQueryFields,
  paginationQueryFields,
} from './commonValidator.js';

export const reportFilterQuerySchema = {
  query: z.object({
    districtId: z.string().trim().optional(),
    checkPostId: z.string().trim().optional(),
    status: z.string().trim().max(40).optional(),
    format: z.enum(['json', 'csv']).optional(),
    ...dateRangeQueryFields,
    ...paginationQueryFields,
  }),
};

export const auditQuerySchema = {
  query: z.object({
    userId: z.string().trim().optional(),
    action: z.string().trim().max(80).optional(),
    entityType: z.string().trim().max(60).optional(),
    entityRef: z.string().trim().max(80).optional(),
    correlationId: z.string().trim().max(80).optional(),
    ...dateRangeQueryFields,
    ...paginationQueryFields,
  }),
};

export const createNotificationSchema = {
  body: z.object({
    userId: z.string().trim().min(1).max(64),
    category: z.enum(NOTIFICATION_CATEGORIES),
    title: z.string().trim().min(3).max(160),
    message: z.string().trim().min(3).max(1000),
    entityType: z.string().trim().max(60).optional().nullable(),
    entityRef: z.string().trim().max(80).optional().nullable(),
  }),
};

export const listNotificationsSchema = {
  query: z.object({
    category: z.enum(NOTIFICATION_CATEGORIES).optional(),
    isRead: z.enum(['true', 'false']).optional(),
    ...paginationQueryFields,
  }),
};
