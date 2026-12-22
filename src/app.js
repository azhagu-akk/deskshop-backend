import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { corsOptions } from './config/cors.js';
import { env } from './config/env.js';
import { getDatabaseStatus } from './config/db.js';
import { openApiSpec } from './config/swagger.js';
import { attachRequestId, requestLogger } from './middlewares/requestLogger.js';
import { apiLimiter } from './middlewares/rateLimit.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import apiV1Routes from './routes/index.js';
import { sendSuccess } from './utils/apiResponse.js';

export const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);

  // Security headers (disable HSTS / HTTPS upgrade in local HTTP development)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      hsts: env.isProd,
      contentSecurityPolicy: env.isProd ? undefined : false,
    })
  );

  // CORS
  app.use(cors(corsOptions));

  // Request correlation & logging
  app.use(attachRequestId);
  app.use(requestLogger);

  // Parsers
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  // Health check (excluded from strict API limiter)
  app.get('/health', (_req, res) => {
    return sendSuccess(res, {
      message: 'Service is healthy.',
      data: {
        status: 'ok',
        environment: env.NODE_ENV,
        currency: env.DEFAULT_CURRENCY,
        database: getDatabaseStatus(),
        cloudinaryConfigured: env.isCloudinaryConfigured,
        smtpConfigured: env.isSmtpConfigured,
        brevoConfigured: env.isBrevoConfigured,
        emailProvider: env.emailProvider,
        smsEnabled: env.isSmsEnabled,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
    });
  });

  // API Documentation (Swagger UI)
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Rate limit API traffic
  app.use('/api', apiLimiter);

  // REST API v1
  app.use('/api/v1', apiV1Routes);

  // 404 & centralized error handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
