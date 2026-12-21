import * as authService from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendCreated, sendSuccess } from '../utils/apiResponse.js';
import {
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from '../utils/jwt.js';

const getRequestMeta = (req) => ({
  userAgent: req.headers['user-agent'] || '',
  ipAddress: req.ip || '',
});

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body, getRequestMeta(req));

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());

  return sendCreated(res, {
    message:
      result.user.role === 'owner'
        ? 'Owner account created. Your business profile is pending admin verification.'
        : 'Account created successfully. Please check your email to verify your address.',
    data: {
      user: result.user,
      ownerProfile: result.ownerProfile,
      accessToken: result.accessToken,
      ...(result.devVerificationToken
        ? { devVerificationToken: result.devVerificationToken }
        : {}),
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body, getRequestMeta(req));

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, {
    message: 'Signed in successfully.',
    data: {
      user: result.user,
      ownerProfile: result.ownerProfile,
      accessToken: result.accessToken,
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const incomingRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
  const result = await authService.rotateRefreshToken(incomingRefresh, getRequestMeta(req));

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, {
    message: 'Token refreshed.',
    data: {
      user: result.user,
      ownerProfile: result.ownerProfile,
      accessToken: result.accessToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const incomingRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
  await authService.logoutSession(incomingRefresh);
  res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());

  return sendSuccess(res, {
    message: 'Signed out successfully.',
    data: null,
  });
});

export const logoutAll = asyncHandler(async (req, res) => {
  await authService.logoutAllSessions(req.user._id);
  res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());

  return sendSuccess(res, {
    message: 'Signed out from all devices.',
    data: null,
  });
});

export const me = asyncHandler(async (req, res) => {
  const data = await authService.getCurrentSession(req.user);
  return sendSuccess(res, {
    message: 'Authenticated session retrieved.',
    data,
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const data = await authService.verifyEmailToken(req.body.token);
  return sendSuccess(res, {
    message: 'Email address verified successfully.',
    data,
  });
});

export const resendVerification = asyncHandler(async (req, res) => {
  await authService.resendVerification(req.body.email);
  return sendSuccess(res, {
    message: 'If an unverified account matches this email, a verification link has been sent.',
    data: null,
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.requestPasswordReset(req.body.email);
  return sendSuccess(res, {
    message: 'If an account matches this email, a password reset link has been sent.',
    data: result.devResetToken ? { devResetToken: result.devResetToken } : null,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPasswordWithToken(req.body);
  res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
  return sendSuccess(res, {
    message: 'Password reset successfully. Please sign in with your new password.',
    data: null,
  });
});
