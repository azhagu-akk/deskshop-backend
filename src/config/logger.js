import { env } from './env.js';

const formatLog = (level, message, meta) => {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta !== undefined ? { meta } : {}),
  };

  if (env.isProd) {
    return JSON.stringify(entry);
  }

  const metaStr = meta !== undefined ? ` ${JSON.stringify(meta)}` : '';
  return `[${entry.timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
};

export const logger = {
  info(message, meta) {
    if (!env.isTest) {
      console.log(formatLog('info', message, meta));
    }
  },
  warn(message, meta) {
    if (!env.isTest) {
      console.warn(formatLog('warn', message, meta));
    }
  },
  error(message, meta) {
    console.error(formatLog('error', message, meta));
  },
  debug(message, meta) {
    if (env.isDev) {
      console.debug(formatLog('debug', message, meta));
    }
  },
};
