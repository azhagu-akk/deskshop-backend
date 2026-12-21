import { ACCOUNT_STATUS, ROLES, VERIFICATION_STATUS } from '../constants/index.js';
import { SpaceOwnerProfile, User } from '../models/index.js';
import { forbidden, unauthorized } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const extractBearerToken = (req) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice(7).trim();
  return token || null;
};

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    return next(unauthorized('Access token is missing.', 'TOKEN_MISSING'));
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(unauthorized('Access token has expired.', 'TOKEN_EXPIRED'));
    }
    return next(unauthorized('Invalid access token.', 'INVALID_TOKEN'));
  }

  if (decoded.type !== 'access' || !decoded.sub) {
    return next(unauthorized('Invalid token type.', 'INVALID_TOKEN'));
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    return next(unauthorized('Account no longer exists.', 'USER_NOT_FOUND'));
  }

  if (user.accountStatus === ACCOUNT_STATUS.SUSPENDED) {
    return next(
      forbidden(
        user.suspensionReason || 'Your account has been suspended. Please contact support.',
        'ACCOUNT_SUSPENDED'
      )
    );
  }

  req.user = user;
  req.auth = { userId: user._id.toString(), role: user.role };
  return next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    const decoded = verifyAccessToken(token);
    if (decoded.type === 'access' && decoded.sub) {
      const user = await User.findById(decoded.sub);
      if (user && user.accountStatus === ACCOUNT_STATUS.ACTIVE) {
        req.user = user;
        req.auth = { userId: user._id.toString(), role: user.role };
      }
    }
  } catch (_err) {
    // Public endpoint proceeds anonymously if optional token is invalid/expired
  }

  return next();
});

export const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(unauthorized('Authentication required.'));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      forbidden('You do not have permission to access this resource.', 'INSUFFICIENT_ROLE')
    );
  }

  return next();
};

export const requireVerifiedOwner = asyncHandler(async (req, _res, next) => {
  if (!req.user) {
    return next(unauthorized('Authentication required.'));
  }

  if (req.user.role !== ROLES.OWNER) {
    return next(forbidden('Owner role is required for this resource.', 'OWNER_REQUIRED'));
  }

  const ownerProfile = await SpaceOwnerProfile.findOne({ userId: req.user._id });
  if (!ownerProfile) {
    return next(
      forbidden('Complete your space owner onboarding profile first.', 'OWNER_PROFILE_MISSING')
    );
  }

  if (ownerProfile.verificationStatus !== VERIFICATION_STATUS.APPROVED) {
    return next(
      forbidden(
        `Your owner account is currently "${ownerProfile.verificationStatus}". Approval is required for this action.`,
        'OWNER_NOT_VERIFIED'
      )
    );
  }

  req.ownerProfile = ownerProfile;
  return next();
});
