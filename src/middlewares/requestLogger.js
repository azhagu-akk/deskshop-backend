import crypto from 'crypto';
import morgan from 'morgan';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export const attachRequestId = (req, res, next) => {
  const incomingId = req.headers['x-request-id'];
  const requestId = typeof incomingId === 'string' && incomingId.length > 0 ? incomingId : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};

morgan.token('request-id', (req) => req.requestId || '-');

export const requestLogger = morgan(
  env.isProd
    ? ':request-id :method :url :status :res[content-length] - :response-time ms'
    : '[:request-id] :method :url :status :response-time ms',
  {
    skip: () => env.isTest,
    stream: {
      write: (message) => logger.info(message.trim()),
    },
  }
);
