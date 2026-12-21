import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password cannot exceed 72 characters.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

export const registerSchema = {
  body: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
      email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
      password: passwordSchema,
      phone: z.string().trim().max(20).optional().default(''),
      role: z.enum(['user', 'owner']).default('user'),
      businessName: z.string().trim().min(2).max(150).optional(),
      businessEmail: z.string().trim().email().toLowerCase().optional(),
      businessPhone: z.string().trim().min(7).max(20).optional(),
      businessAddress: z
        .object({
          street: z.string().trim().max(200).optional().default(''),
          city: z.string().trim().max(100).optional().default(''),
          state: z.string().trim().max(100).optional().default(''),
          country: z.string().trim().max(100).optional().default('India'),
          postalCode: z.string().trim().max(20).optional().default(''),
        })
        .optional(),
    })
    .superRefine((data, ctx) => {
      if (data.role === 'owner' && !data.businessName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['businessName'],
          message: 'Business name is required for space owner registration.',
        });
      }
    }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
    password: z.string().min(1, 'Password is required.'),
  }),
};

export const verifyEmailSchema = {
  body: z.object({
    token: z.string().trim().min(10, 'Invalid verification token.'),
  }),
};

export const resendVerificationSchema = {
  body: z.object({
    email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().trim().min(10, 'Invalid reset token.'),
    newPassword: passwordSchema,
  }),
};
