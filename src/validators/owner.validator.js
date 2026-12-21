import { z } from 'zod';

const businessAddressSchema = z.object({
  street: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  country: z.string().trim().max(100).optional().default('India'),
  postalCode: z.string().trim().max(20).optional().default(''),
});

export const ownerOnboardingSchema = {
  body: z.object({
    businessName: z.string().trim().min(2, 'Business name is required.').max(150),
    businessEmail: z.string().trim().email('Enter a valid business email.').toLowerCase(),
    businessPhone: z.string().trim().min(7, 'Enter a valid business phone.').max(20),
    taxId: z.string().trim().max(50).optional().default(''),
    businessAddress: businessAddressSchema.optional().default({}),
    description: z.string().trim().max(1500).optional().default(''),
  }),
};

export const updateOwnerProfileSchema = {
  body: z
    .object({
      businessName: z.string().trim().min(2).max(150).optional(),
      businessEmail: z.string().trim().email().toLowerCase().optional(),
      businessPhone: z.string().trim().min(7).max(20).optional(),
      taxId: z.string().trim().max(50).optional(),
      businessAddress: businessAddressSchema.partial().optional(),
      description: z.string().trim().max(1500).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one field to update.',
    }),
};

export const ownerDocumentBodySchema = {
  body: z.object({
    docType: z.enum(['business_registration', 'identity_proof', 'address_proof', 'other']),
  }),
};

export const ownerDocIdParamSchema = {
  params: z.object({
    docId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid document identifier.'),
  }),
};
