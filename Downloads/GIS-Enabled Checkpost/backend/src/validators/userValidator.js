import { z } from 'zod';
import { ALL_ROLES } from '../utils/constants.js';
import { idParamSchema, paginationQueryFields } from './commonValidator.js';

export const createUserSchema = {
  body: z.object({
    username: z
      .string()
      .trim()
      .min(3)
      .max(50)
      .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores, and hyphens'),
    password: z
      .string()
      .min(8)
      .max(128)
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one digit'),
    fullName: z.string().trim().min(2).max(120),
    badgeNumber: z.string().trim().min(2).max(40).optional().nullable(),
    email: z.string().trim().email().max(120).optional().nullable(),
    phone: z.string().trim().min(7).max(20).optional().nullable(),
    role: z.enum(ALL_ROLES),
    districtId: z.string().trim().min(1).max(64).optional().nullable(),
  }),
};

export const updateUserSchema = {
  params: idParamSchema,
  body: z
    .object({
      fullName: z.string().trim().min(2).max(120).optional(),
      badgeNumber: z.string().trim().min(2).max(40).optional().nullable(),
      email: z.string().trim().email().max(120).optional().nullable(),
      phone: z.string().trim().min(7).max(20).optional().nullable(),
      role: z.enum(ALL_ROLES).optional(),
      districtId: z.string().trim().min(1).max(64).optional().nullable(),
      isActive: z.boolean().optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const updateUserStatusSchema = {
  params: idParamSchema,
  body: z.object({
    isActive: z.boolean(),
  }),
};

export const listUsersQuerySchema = {
  query: z.object({
    role: z.enum(ALL_ROLES).optional(),
    districtId: z.string().trim().optional(),
    isActive: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
    ...paginationQueryFields,
  }),
};
