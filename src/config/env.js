import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_NAME: z.string().default('DeskShop'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  DEFAULT_CURRENCY: z.enum(['INR', 'USD']).default('INR'),
  INSTANT_BOOK_DEFAULT: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),

  MONGODB_URI: z.string().default(''),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev_only_access_secret_change_in_production_12345'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev_only_refresh_secret_change_in_production_12345'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  JWT_ISSUER: z.string().default('smart-coworking-api'),

  COOKIE_SECURE: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: z.string().optional().default(''),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(20),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  BREVO_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('DeskShop <no-reply@deskshop.local>'),

  SMS_NOTIFICATIONS_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

const normalizeUrl = (url = '') => url.trim().replace(/\/+$/, '');

export const env = {
  ...data,
  CLIENT_URL: normalizeUrl(data.CLIENT_URL),
  isProd: data.NODE_ENV === 'production',
  isDev: data.NODE_ENV === 'development',
  isTest: data.NODE_ENV === 'test',
  corsOrigins: data.CORS_ORIGINS.split(',')
    .map((origin) => normalizeUrl(origin))
    .filter(Boolean),
  isCloudinaryConfigured: Boolean(
    data.CLOUDINARY_CLOUD_NAME && data.CLOUDINARY_API_KEY && data.CLOUDINARY_API_SECRET
  ),
  isBrevoConfigured: Boolean(data.BREVO_API_KEY && data.BREVO_API_KEY.trim()),
  isSmtpConfigured: Boolean(data.SMTP_HOST && data.SMTP_USER && data.SMTP_PASS),
  emailProvider:
    data.BREVO_API_KEY && data.BREVO_API_KEY.trim()
      ? 'brevo'
      : data.SMTP_HOST && data.SMTP_USER && data.SMTP_PASS
        ? 'smtp'
        : 'none',
  isSmsEnabled: Boolean(
    data.SMS_NOTIFICATIONS_ENABLED &&
      data.TWILIO_ACCOUNT_SID &&
      data.TWILIO_AUTH_TOKEN &&
      data.TWILIO_FROM_NUMBER
  ),
};

if (env.isProd && !env.MONGODB_URI) {
  console.error('MONGODB_URI is required in production.');
  process.exit(1);
}

if (
  env.isProd &&
  (env.JWT_ACCESS_SECRET.startsWith('dev_only_') ||
    env.JWT_REFRESH_SECRET.startsWith('dev_only_'))
) {
  console.error('Strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required in production.');
  process.exit(1);
}
