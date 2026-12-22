import { z } from 'zod';
import { CURRENCIES } from '../constants/index.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid identifier.');

const operatingHourSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  openTime: z.string().regex(/^\d{2}:\d{2}$/),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/),
  isClosed: z.boolean().default(false),
});

const pricingSchema = z
  .object({
    currency: z.enum(Object.values(CURRENCIES)).default('INR'),
    hourlyRate: z.number().min(0).nullable().optional(),
    dailyRate: z.number().min(0).nullable().optional(),
    monthlyRate: z.number().min(0).nullable().optional(),
    securityDeposit: z.number().min(0).default(0),
    taxPercent: z.number().min(0).max(50).default(18),
  })
  .refine(
    (p) =>
      (p.hourlyRate !== null && p.hourlyRate !== undefined && p.hourlyRate >= 0) ||
      (p.dailyRate !== null && p.dailyRate !== undefined && p.dailyRate >= 0) ||
      (p.monthlyRate !== null && p.monthlyRate !== undefined && p.monthlyRate >= 0),
    { message: 'Provide at least one pricing rate (hourly, daily, or monthly).' }
  );

export const createWorkspaceSchema = {
  body: z.object({
    name: z.string().trim().min(3, 'Name must be at least 3 characters.').max(120),
    description: z.string().trim().min(20, 'Description must be at least 20 characters.').max(3000),
    categoryId: objectId.optional().nullable(),
    workspaceType: z.string().trim().min(2).max(60),
    environmentTags: z.array(z.string().trim().min(2).max(60)).max(12).optional().default([]),
    address: z.object({
      street: z.string().trim().min(2).max(200),
      landmark: z.string().trim().max(150).optional().default(''),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(100),
      country: z.string().trim().min(2).max(100).default('India'),
      postalCode: z.string().trim().max(20).optional().default(''),
    }),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    totalAreaSqFt: z.number().min(20, 'Minimum area is 20 sq. ft.').max(500000),
    seatingCapacity: z.number().int().min(1, 'Minimum capacity is 1 seat.').max(5000),
    pricing: pricingSchema,
    amenities: z.array(objectId).optional().default([]),
    operatingHours: z.array(operatingHourSchema).length(7).optional(),
    slotDurationMinutes: z.enum(['30', '60']).or(z.number().refine((v) => v === 30 || v === 60)).optional().default(60),
    bookingPolicy: z
      .object({
        instantBook: z.boolean().default(false),
        cancellationWindowHours: z.number().int().min(0).max(720).default(24),
        minBookingHours: z.number().int().min(1).max(24).default(1),
        maxBookingDays: z.number().int().min(1).max(365).default(30),
      })
      .optional(),
  }),
};

export const updateWorkspaceSchema = {
  params: z.object({ id: objectId }),
  body: z
    .object({
      name: z.string().trim().min(3).max(120).optional(),
      description: z.string().trim().min(20).max(3000).optional(),
      categoryId: objectId.optional(),
      workspaceType: z.string().trim().min(2).max(60).optional(),
      environmentTags: z.array(z.string().trim().min(2).max(60)).max(12).optional(),
      address: z
        .object({
          street: z.string().trim().min(2).max(200).optional(),
          landmark: z.string().trim().max(150).optional(),
          city: z.string().trim().min(2).max(100).optional(),
          state: z.string().trim().min(2).max(100).optional(),
          country: z.string().trim().min(2).max(100).optional(),
          postalCode: z.string().trim().max(20).optional(),
        })
        .optional(),
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
      totalAreaSqFt: z.number().min(20).max(500000).optional(),
      seatingCapacity: z.number().int().min(1).max(5000).optional(),
      pricing: z
        .object({
          currency: z.enum(Object.values(CURRENCIES)).optional(),
          hourlyRate: z.number().min(0).nullable().optional(),
          dailyRate: z.number().min(0).nullable().optional(),
          monthlyRate: z.number().min(0).nullable().optional(),
          securityDeposit: z.number().min(0).optional(),
          taxPercent: z.number().min(0).max(50).optional(),
        })
        .optional(),
      amenities: z.array(objectId).optional(),
      operatingHours: z.array(operatingHourSchema).length(7).optional(),
      availabilityStatus: z
        .enum(['available', 'limited', 'full', 'temporarily_closed'])
        .optional(),
      bookingPolicy: z
        .object({
          instantBook: z.boolean().optional(),
          cancellationWindowHours: z.number().int().min(0).max(720).optional(),
          minBookingHours: z.number().int().min(1).max(24).optional(),
          maxBookingDays: z.number().int().min(1).max(365).optional(),
        })
        .optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: 'Provide at least one field to update.' }),
};

export const publishWorkspaceSchema = {
  params: z.object({ id: objectId }),
  body: z.object({ isPublished: z.boolean() }),
};

export const compareWorkspacesSchema = {
  body: z.object({
    workspaceIds: z.array(objectId).min(2, 'Select at least 2 workspaces.').max(4, 'Compare up to 4 workspaces.'),
  }),
};

export const amenitySchema = {
  body: z.object({
    name: z.string().trim().min(2).max(80),
    icon: z.string().trim().min(1).max(50).default('CheckCircle2'),
    category: z
      .enum(['connectivity', 'comfort', 'facility', 'security', 'access', 'food_beverage'])
      .default('facility'),
    description: z.string().trim().max(250).optional().default(''),
  }),
};

export const updateAmenitySchema = {
  params: z.object({ id: objectId }),
  body: amenitySchema.body.partial(),
};

export const toggleAmenitySchema = {
  params: z.object({ id: objectId }),
  body: z.object({ isActive: z.boolean() }),
};

export const createWorkspaceOptionSchema = {
  body: z.object({
    kind: z.enum(['workspace_type', 'environment_tag', 'document_type']),
    label: z.string().trim().min(2, 'Label must be at least 2 characters.').max(80),
    value: z.string().trim().max(60).optional(),
  }),
};

export const updateWorkspaceOptionSchema = {
  params: z.object({ id: objectId }),
  body: z.object({
    label: z.string().trim().min(2, 'Label must be at least 2 characters.').max(80),
  }),
};

export const toggleWorkspaceOptionSchema = {
  params: z.object({ id: objectId }),
  body: z.object({ isActive: z.boolean() }),
};
