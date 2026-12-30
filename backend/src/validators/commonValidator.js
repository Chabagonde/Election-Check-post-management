import { z } from 'zod';

export const idParamSchema = z.object({
  id: z.string().trim().min(1, 'ID is required').max(64),
});

export const paginationQueryFields = {
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
};

export const optionalDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Invalid date format. Use ISO 8601 (e.g. 2026-12-29 or 2026-12-29T10:00:00Z).',
  })
  .optional();

export const requiredDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Invalid date format. Use ISO 8601.',
  });

export const latitudeField = z.coerce
  .number()
  .finite()
  .min(-90, 'Latitude must be between -90 and 90')
  .max(90, 'Latitude must be between -90 and 90');

export const longitudeField = z.coerce
  .number()
  .finite()
  .min(-180, 'Longitude must be between -180 and 180')
  .max(180, 'Longitude must be between -180 and 180');

export const dateRangeQueryFields = {
  startDate: optionalDateString,
  endDate: optionalDateString,
};
