import { z } from 'zod';

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password cannot exceed 72 characters.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

export const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
      phone: z.string().trim().max(20).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one field to update.',
    }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: strongPassword,
  }),
};

export const updatePreferencesSchema = {
  body: z.object({
    preferredCity: z.string().trim().max(100).optional(),
    preferredWorkspaceTypes: z.array(z.string().trim().min(2).max(60)).max(12).optional(),
    expectedEnvironment: z.array(z.string().trim().min(2).max(60)).max(12).optional(),
    maxBudget: z.number().min(0).nullable().optional(),
    teamSize: z.number().int().min(1).max(500).optional(),
    minAreaSqFt: z.number().min(0).nullable().optional(),
    emailNotifications: z.boolean().optional(),
    smsNotifications: z.boolean().optional(),
    theme: z.enum(['light', 'dark', 'system']).optional(),
  }),
};

export const paginationQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    status: z.string().trim().optional(),
  }),
};
