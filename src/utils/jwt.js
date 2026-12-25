import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const REFRESH_COOKIE_NAME = 'cw_refresh_token';

export const generateRandomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

export const hashToken = (token) =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

export const signAccessToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      issuer: env.JWT_ISSUER,
    }
  );

export const signRefreshToken = ({ userId, familyId }) =>
  jwt.sign(
    {
      sub: userId.toString(),
      fid: familyId,
      jti: crypto.randomUUID(),
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN,
      issuer: env.JWT_ISSUER,
    }
  );

export const verifyAccessToken = (token) =>
  jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: env.JWT_ISSUER,
  });

export const verifyRefreshToken = (token) =>
  jwt.verify(token, env.JWT_REFRESH_SECRET, {
    issuer: env.JWT_ISSUER,
  });

export const parseDurationMs = (durationStr = '7d') => {
  const match = String(durationStr).match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]);
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[match[2]];
};

// Omit maxAge/expires so cw_refresh_token is strictly a session cookie
export const getRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE || env.isProd,
  sameSite: env.COOKIE_SAME_SITE,
  path: '/api/v1/auth',
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
});

export const getClearRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE || env.isProd,
  sameSite: env.COOKIE_SAME_SITE,
  path: '/api/v1/auth',
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
});
