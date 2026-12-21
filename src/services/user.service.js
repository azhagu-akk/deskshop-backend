import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { sendEmailInBackground } from '../config/mail.js';
import { BOOKING_STATUS } from '../constants/index.js';
import {
  Booking,
  Favorite,
  Inquiry,
  Notification,
  RefreshToken,
  User,
} from '../models/index.js';
import { emailVerificationTemplate } from '../templates/emailTemplates.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import {
  deleteFromCloudinary,
  uploadBufferToCloudinary,
} from '../utils/cloudinaryUpload.js';
import { generateRandomToken, hashToken } from '../utils/jwt.js';

export const getUserProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw notFound('User not found.');
  return user.toJSON();
};

export const updateUserProfile = async (userId, updates) => {
  const user = await User.findById(userId);
  if (!user) throw notFound('User not found.');

  let emailChanged = false;

  if (updates.email && updates.email !== user.email) {
    const existing = await User.findOne({ email: updates.email, _id: { $ne: userId } });
    if (existing) {
      throw conflict('That email address is already registered to another account.', 'EMAIL_EXISTS');
    }
    user.email = updates.email;
    user.isEmailVerified = false;
    const rawToken = generateRandomToken(32);
    user.emailVerificationTokenHash = hashToken(rawToken);
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    emailChanged = true;

    const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${rawToken}`;
    const tpl = emailVerificationTemplate({ name: user.name, verifyUrl });
    sendEmailInBackground({ to: user.email, ...tpl });
  }

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.phone !== undefined) user.phone = updates.phone;

  await user.save();

  return {
    user: user.toJSON(),
    emailChanged,
  };
};

export const uploadUserAvatar = async (userId, file) => {
  if (!file) {
    throw badRequest('Please attach an image file under field "avatar".', undefined, 'FILE_MISSING');
  }

  const user = await User.findById(userId);
  if (!user) throw notFound('User not found.');

  const uploaded = await uploadBufferToCloudinary(file.buffer, {
    folder: 'coworking/avatars',
    resourceType: 'image',
    transformation: [{ width: 400, height: 400, crop: 'fill', gravity: 'face', quality: 'auto' }],
  });

  if (user.avatar?.publicId) {
    await deleteFromCloudinary(user.avatar.publicId, { resourceType: 'image' });
  }

  user.avatar = { url: uploaded.url, publicId: uploaded.publicId };
  await user.save();

  return user.toJSON();
};

export const changeUserPassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw notFound('User not found.');

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw badRequest('Current password is incorrect.', undefined, 'INVALID_CURRENT_PASSWORD');
  }

  if (currentPassword === newPassword) {
    throw badRequest('New password must be different from your current password.');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  await RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });

  return { changed: true };
};

export const updateUserPreferences = async (userId, prefs) => {
  const user = await User.findById(userId);
  if (!user) throw notFound('User not found.');

  user.preferences = {
    ...user.preferences.toObject(),
    ...prefs,
  };
  await user.save();

  return user.toJSON();
};

export const getUserDashboardSummary = async (userId) => {
  const now = new Date();
  const [
    totalBookings,
    upcomingBookings,
    pendingBookings,
    completedBookings,
    favoritesCount,
    openInquiriesCount,
    unreadNotifications,
    recentBookings,
  ] = await Promise.all([
    Booking.countDocuments({ userId }),
    Booking.countDocuments({
      userId,
      status: BOOKING_STATUS.CONFIRMED,
      startAt: { $gte: now },
    }),
    Booking.countDocuments({ userId, status: BOOKING_STATUS.PENDING }),
    Booking.countDocuments({ userId, status: BOOKING_STATUS.COMPLETED }),
    Favorite.countDocuments({ userId }),
    Inquiry.countDocuments({ userId, status: { $in: ['open', 'in_progress', 'responded'] } }),
    Notification.countDocuments({ recipientId: userId, isRead: false }),
    Booking.find({ userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('workspaceId', 'name address.city workspaceType images pricing'),
  ]);

  return {
    stats: {
      totalBookings,
      upcomingBookings,
      pendingBookings,
      completedBookings,
      favoritesCount,
      openInquiriesCount,
      unreadNotifications,
    },
    recentBookings,
  };
};

export const getUserBookingsHistory = async (userId, { page = 1, limit = 10, status }) => {
  const filter = { userId };
  if (status && Object.values(BOOKING_STATUS).includes(status)) {
    filter.status = status;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('workspaceId', 'name slug address.city workspaceType images pricing'),
    Booking.countDocuments(filter),
  ]);

  return { items, total, page, limit };
};
