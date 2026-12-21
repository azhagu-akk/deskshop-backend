import { Router } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';
import { env } from '../config/env.js';
import { getDatabaseStatus } from '../config/db.js';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import ownerRoutes from './owner.routes.js';
import workspaceRoutes from './workspace.routes.js';
import amenityRoutes from './amenity.routes.js';
import optionRoutes from './option.routes.js';
import searchRoutes from './search.routes.js';
import recommendationRoutes from './recommendation.routes.js';
import availabilityRoutes from './availability.routes.js';
import bookingRoutes from './booking.routes.js';
import inquiryRoutes from './inquiry.routes.js';
import meetingRoutes from './meeting.routes.js';
import notificationRoutes from './notification.routes.js';
import reviewRoutes from './review.routes.js';
import favoriteRoutes from './favorite.routes.js';
import adminRoutes from './admin.routes.js';
import analyticsRoutes from './analytics.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/owners', ownerRoutes);
router.use('/workspaces', workspaceRoutes);
router.use('/amenities', amenityRoutes);
router.use('/options', optionRoutes);
router.use('/search', searchRoutes);
router.use('/recommendations', recommendationRoutes);
router.use('/availability', availabilityRoutes);
router.use('/bookings', bookingRoutes);
router.use('/inquiries', inquiryRoutes);
router.use('/meetings', meetingRoutes);
router.use('/notifications', notificationRoutes);
router.use('/reviews', reviewRoutes);
router.use('/favorites', favoriteRoutes);
router.use('/admin', adminRoutes);
router.use('/analytics', analyticsRoutes);

router.get('/', (_req, res) => {
  return sendSuccess(res, {
    message: `${env.APP_NAME} API v1`,
    data: {
      version: 'v1',
      currency: env.DEFAULT_CURRENCY,
      instantBookDefault: env.INSTANT_BOOK_DEFAULT,
      smsNotificationsEnabled: env.isSmsEnabled,
      databaseStatus: getDatabaseStatus(),
      docsUrl: '/api/docs',
      modules: [
        'auth',
        'users',
        'owners',
        'workspaces',
        'amenities',
        'search',
        'recommendations',
        'availability',
        'bookings',
        'inquiries',
        'meetings',
        'notifications',
        'reviews',
        'favorites',
        'admin',
        'analytics',
      ],
    },
  });
});

export default router;
