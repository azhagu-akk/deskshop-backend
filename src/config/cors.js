import { env } from './env.js';

export const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (Postman, curl, mobile, health checks)
    if (!origin) {
      return callback(null, true);
    }

    const isLocalDevOrigin =
      !env.isProd &&
      (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'));

    if (env.corsOrigins.includes(origin) || isLocalDevOrigin) {
      return callback(null, true);
    }

    const err = new Error(`CORS policy blocked origin: ${origin}`);
    err.statusCode = 403;
    return callback(err, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id'],
  maxAge: 86400,
};
