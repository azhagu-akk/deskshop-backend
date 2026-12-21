import cron from 'node-cron';
import { logger } from '../config/logger.js';
import { BOOKING_STATUS } from '../constants/index.js';
import { Booking, RefreshToken } from '../models/index.js';

export const startBackgroundJobs = () => {
  // Every 15 minutes: mark elapsed confirmed bookings as completed
  cron.schedule('*/15 * * * *', async () => {
    try {
      const now = new Date();
      const result = await Booking.updateMany(
        { status: BOOKING_STATUS.CONFIRMED, endAt: { $lte: now } },
        {
          $set: { status: BOOKING_STATUS.COMPLETED, completedAt: now },
          $push: {
            statusHistory: {
              status: BOOKING_STATUS.COMPLETED,
              reason: 'Auto-completed after booking end time',
              changedAt: now,
            },
          },
        }
      );
      if (result.modifiedCount > 0) {
        logger.info('Auto-completed elapsed bookings', { count: result.modifiedCount });
      }
    } catch (err) {
      logger.warn('Booking auto-complete job error', { message: err.message });
    }
  });

  // Daily at 03:00 UTC: purge expired/revoked refresh tokens
  cron.schedule('0 3 * * *', async () => {
    try {
      const res = await RefreshToken.deleteMany({
        $or: [{ expiresAt: { $lt: new Date() } }, { revokedAt: { $ne: null } }],
      });
      if (res.deletedCount > 0) {
        logger.info('Cleaned expired refresh tokens', { count: res.deletedCount });
      }
    } catch (err) {
      logger.warn('Refresh token cleanup job error', { message: err.message });
    }
  });

  logger.info('Background cron jobs registered.');
};
