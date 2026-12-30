import { z } from 'zod';

export const loginSchema = {
  body: z.object({
    username: z
      .string()
      .trim()
      .min(3, 'Username or email must be at least 3 characters')
      .max(120, 'Username or email is too long'),
    password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  }),
};

export const registerSchema = {
  body: z.object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name is too long'),
    username: z
      .string()
      .trim()
      .min(3, 'Username or email must be at least 3 characters')
      .max(120, 'Username or email is too long'),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters')
      .max(128),
    role: z
      .enum(['CHECK_POST_OFFICER', 'SENIOR_ADMIN', 'DISTRICT_OFFICER'])
      .optional()
      .default('CHECK_POST_OFFICER'),
  }),
};

export const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required').max(128),
      newPassword: z
        .string()
        .min(8, 'New password must be at least 8 characters')
        .max(128)
        .regex(/[A-Z]/, 'New password must contain at least one uppercase letter')
        .regex(/[a-z]/, 'New password must contain at least one lowercase letter')
        .regex(/[0-9]/, 'New password must contain at least one digit'),
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
      message: 'New password must be different from current password',
      path: ['newPassword'],
    }),
};
