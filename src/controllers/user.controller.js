import * as userService from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendSuccess } from '../utils/apiResponse.js';

export const getProfile = asyncHandler(async (req, res) => {
  const user = await userService.getUserProfile(req.user._id);
  return sendSuccess(res, { message: 'Profile retrieved.', data: { user } });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const result = await userService.updateUserProfile(req.user._id, req.body);
  return sendSuccess(res, {
    message: result.emailChanged
      ? 'Profile updated. Please verify your new email address.'
      : 'Profile updated successfully.',
    data: result,
  });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  const user = await userService.uploadUserAvatar(req.user._id, req.file);
  return sendSuccess(res, {
    message: 'Profile picture updated.',
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  await userService.changeUserPassword(req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Password changed successfully. Other sessions have been signed out.',
    data: null,
  });
});

export const updatePreferences = asyncHandler(async (req, res) => {
  const user = await userService.updateUserPreferences(req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Preferences saved.',
    data: { user },
  });
});

export const getDashboard = asyncHandler(async (req, res) => {
  const data = await userService.getUserDashboardSummary(req.user._id);
  return sendSuccess(res, {
    message: 'User dashboard retrieved.',
    data,
  });
});

export const getBookings = asyncHandler(async (req, res) => {
  const { items, total, page, limit } = await userService.getUserBookingsHistory(
    req.user._id,
    req.query
  );
  return sendSuccess(res, {
    message: 'Booking history retrieved.',
    data: { bookings: items },
    meta: buildPaginationMeta({ page, limit, total }),
  });
});
