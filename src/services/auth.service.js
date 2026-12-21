import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { sendEmailInBackground } from '../config/mail.js';
import { ACCOUNT_STATUS, ROLES, VERIFICATION_STATUS } from '../constants/index.js';
import { RefreshToken, SpaceOwnerProfile, User } from '../models/index.js';
import {
  emailVerificationTemplate,
  passwordResetTemplate,
  registrationWelcomeTemplate,
} from '../templates/emailTemplates.js';
import { badRequest, conflict, forbidden, unauthorized } from '../utils/AppError.js';
import {
  generateRandomToken,
  hashToken,
  parseDurationMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { notifyAllAdmins } from './notification.service.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

const sanitizeUser = (user) => (user ? user.toJSON() : null);

const createSessionTokens = async ({ user, familyId, userAgent = '', ipAddress = '' }) => {
  const sid = familyId || crypto.randomUUID();
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken({ userId: user._id, familyId: sid });
  const tokenHash = hashToken(refreshToken);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    familyId: sid,
    expiresAt: new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRES_IN)),
    userAgent: String(userAgent).slice(0, 300),
    ipAddress: String(ipAddress).slice(0, 100),
  });

  return { accessToken, refreshToken, tokenHash, familyId: sid };
};

const sendVerificationEmailForUser = async (user) => {
  const rawToken = generateRandomToken(32);
  user.emailVerificationTokenHash = hashToken(rawToken);
  user.emailVerificationExpires = new Date(Date.now() + EMAIL_VERIFY_TTL_MS);
  await user.save();

  const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${rawToken}`;
  const template = emailVerificationTemplate({ name: user.name, verifyUrl });
  sendEmailInBackground({ to: user.email, ...template });

  return env.isDev ? { devVerificationToken: rawToken } : {};
};

export const registerUser = async (payload, meta = {}) => {
  const existing = await User.findOne({ email: payload.email });
  if (existing) {
    throw conflict('An account with this email already exists.', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(payload.password, 12);

  const user = await User.create({
    name: payload.name,
    email: payload.email,
    passwordHash,
    phone: payload.phone || '',
    role: payload.role === ROLES.OWNER ? ROLES.OWNER : ROLES.USER,
    isEmailVerified: false,
    accountStatus: ACCOUNT_STATUS.ACTIVE,
  });

  let ownerProfile = null;
  if (user.role === ROLES.OWNER) {
    ownerProfile = await SpaceOwnerProfile.create({
      userId: user._id,
      businessName: payload.businessName,
      businessEmail: payload.businessEmail || user.email,
      businessPhone: payload.businessPhone || payload.phone || 'pending',
      businessAddress: payload.businessAddress || {},
      verificationStatus: VERIFICATION_STATUS.PENDING,
    });
    await notifyAllAdmins({
      type: 'owner_verification',
      title: 'New Owner Verification Request',
      message: `${payload.businessName} (${user.email}) registered and awaits admin approval.`,
      entityType: 'owner_profile',
      entityId: ownerProfile._id,
      dedupeKey: `owner_pending:${ownerProfile._id}`,
    });
  }

  const verifyMeta = await sendVerificationEmailForUser(user);
  const welcomeTpl = registrationWelcomeTemplate({ name: user.name, role: user.role });
  sendEmailInBackground({ to: user.email, ...welcomeTpl });

  const tokens = await createSessionTokens({
    user,
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
  });

  return {
    user: sanitizeUser(user),
    ownerProfile: ownerProfile ? ownerProfile.toJSON() : null,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    ...verifyMeta,
  };
};

export const loginUser = async ({ email, password }, meta = {}) => {
  const user = await User.findOne({ email }).select('+passwordHash +failedLoginAttempts +lockUntil');

  if (!user) {
    throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    const remainingMinutes = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw forbidden(
      `Account temporarily locked due to repeated failed attempts. Try again in ${remainingMinutes} minute(s).`,
      'ACCOUNT_LOCKED'
    );
  }

  if (user.accountStatus === ACCOUNT_STATUS.SUSPENDED) {
    throw forbidden(
      user.suspensionReason || 'Your account has been suspended. Please contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    const nextAttempts = (user.failedLoginAttempts || 0) + 1;
    user.failedLoginAttempts = nextAttempts;
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await user.save();
    throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();

  const ownerProfile =
    user.role === ROLES.OWNER ? await SpaceOwnerProfile.findOne({ userId: user._id }) : null;

  const tokens = await createSessionTokens({
    user,
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
  });

  return {
    user: sanitizeUser(user),
    ownerProfile: ownerProfile ? ownerProfile.toJSON() : null,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
};

export const rotateRefreshToken = async (rawRefreshToken, meta = {}) => {
  if (!rawRefreshToken) {
    throw unauthorized('Refresh token is missing.', 'REFRESH_MISSING');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch (_err) {
    throw unauthorized('Invalid or expired refresh token.', 'REFRESH_INVALID');
  }

  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.fid) {
    throw unauthorized('Invalid refresh token payload.', 'REFRESH_INVALID');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored) {
    // Possible stolen/replayed token not found -> revoke entire family for safety
    await RefreshToken.updateMany(
      { familyId: decoded.fid, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw unauthorized('Session expired. Please sign in again.', 'REFRESH_INVALID');
  }

  if (stored.revokedAt) {
    // Reuse detection: revoke whole family!
    await RefreshToken.updateMany(
      { familyId: stored.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw unauthorized('Security alert: refresh token reuse detected. Please sign in again.', 'REFRESH_REUSED');
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    stored.revokedAt = new Date();
    await stored.save();
    throw unauthorized('Refresh token has expired.', 'REFRESH_EXPIRED');
  }

  const user = await User.findById(stored.userId);
  if (!user || user.accountStatus === ACCOUNT_STATUS.SUSPENDED) {
    stored.revokedAt = new Date();
    await stored.save();
    throw forbidden('Account is unavailable or suspended.', 'ACCOUNT_SUSPENDED');
  }

  const nextTokens = await createSessionTokens({
    user,
    familyId: stored.familyId,
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
  });

  stored.revokedAt = new Date();
  stored.replacedByHash = nextTokens.tokenHash;
  await stored.save();

  const ownerProfile =
    user.role === ROLES.OWNER ? await SpaceOwnerProfile.findOne({ userId: user._id }) : null;

  return {
    user: sanitizeUser(user),
    ownerProfile: ownerProfile ? ownerProfile.toJSON() : null,
    accessToken: nextTokens.accessToken,
    refreshToken: nextTokens.refreshToken,
  };
};

export const logoutSession = async (rawRefreshToken) => {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });
  if (stored) {
    await RefreshToken.updateMany(
      { familyId: stored.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
};

export const logoutAllSessions = async (userId) => {
  await RefreshToken.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};

export const getCurrentSession = async (user) => {
  const ownerProfile =
    user.role === ROLES.OWNER ? await SpaceOwnerProfile.findOne({ userId: user._id }) : null;
  return {
    user: sanitizeUser(user),
    ownerProfile: ownerProfile ? ownerProfile.toJSON() : null,
  };
};

export const verifyEmailToken = async (rawToken) => {
  const tokenHash = hashToken(rawToken);
  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpires: { $gt: new Date() },
  }).select('+emailVerificationTokenHash +emailVerificationExpires');

  if (!user) {
    throw badRequest('Verification link is invalid or has expired.', undefined, 'INVALID_VERIFY_TOKEN');
  }

  user.isEmailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  return { user: sanitizeUser(user) };
};

export const resendVerification = async (email) => {
  const user = await User.findOne({ email });
  if (!user || user.isEmailVerified) {
    // Generic response prevents email enumeration
    return { sent: true };
  }
  await sendVerificationEmailForUser(user);
  return { sent: true };
};

export const requestPasswordReset = async (email) => {
  const user = await User.findOne({ email }).select('+passwordResetTokenHash +passwordResetExpires');
  if (!user || user.accountStatus === ACCOUNT_STATUS.SUSPENDED) {
    return { sent: true };
  }

  const rawToken = generateRandomToken(32);
  user.passwordResetTokenHash = hashToken(rawToken);
  user.passwordResetExpires = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
  await user.save();

  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${rawToken}`;
  const template = passwordResetTemplate({ name: user.name, resetUrl });
  sendEmailInBackground({ to: user.email, ...template });

  return {
    sent: true,
    ...(env.isDev ? { devResetToken: rawToken } : {}),
  };
};

export const resetPasswordWithToken = async ({ token, newPassword }) => {
  const tokenHash = hashToken(token);
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordHash +passwordResetTokenHash +passwordResetExpires');

  if (!user) {
    throw badRequest('Password reset link is invalid or has expired.', undefined, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  // Revoke all existing sessions on password reset
  await logoutAllSessions(user._id);

  return { reset: true };
};
