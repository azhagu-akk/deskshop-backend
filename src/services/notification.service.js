import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { sendEmail } from '../config/mail.js';
import { ROLES, SOCKET_EVENTS } from '../constants/index.js';
import { Notification, User } from '../models/index.js';
import { emitToRoom } from '../sockets/index.js';

const sendSmsIfEnabled = async ({ to, message }) => {
  if (!env.isSmsEnabled || !to) {
    return 'skipped';
  }
  // Optional Twilio integration hook (disabled by default via SMS_NOTIFICATIONS_ENABLED=false)
  try {
    logger.info('[SMS HOOK] Would dispatch SMS via Twilio', { to, preview: message.slice(0, 80) });
    return 'sent';
  } catch (_err) {
    return 'failed';
  }
};

export const dispatchNotification = async ({
  recipientId,
  type,
  title,
  message,
  entityType = 'system',
  entityId = null,
  dedupeKey = undefined,
  emailSubject = null,
  emailHtml = null,
}) => {
  if (!recipientId) return null;

  try {
    const existing = dedupeKey ? await Notification.findOne({ dedupeKey }) : null;
    if (existing) {
      return existing; // Strictly prevent duplicate notifications
    }

    const user = await User.findById(recipientId).select('email phone name preferences');
    const shouldSendEmail =
      Boolean(user?.email) &&
      user?.preferences?.emailNotifications !== false &&
      Boolean(emailSubject || emailHtml);
    let smsStatus = 'skipped';

    if (env.isSmsEnabled && user?.preferences?.smsNotifications && user?.phone) {
      smsStatus = await sendSmsIfEnabled({ to: user.phone, message });
    }

    const notification = await Notification.create({
      recipientId,
      type,
      title,
      message,
      entityType,
      entityId,
      ...(dedupeKey ? { dedupeKey } : {}),
      channels: {
        inApp: true,
        email: 'skipped',
        sms: smsStatus,
      },
    });

    const unreadCount = await Notification.countDocuments({ recipientId, isRead: false });
    emitToRoom(`user:${recipientId.toString()}`, SOCKET_EVENTS.NOTIFICATION_NEW, {
      notification,
      unreadCount,
    });

    // Send email asynchronously so slow or blocked SMTP never times out API requests
    if (shouldSendEmail) {
      sendEmail({
        to: user.email,
        subject: emailSubject || title,
        text: message,
        html:
          emailHtml ||
          `<div style="font-family:Inter,Arial,sans-serif;padding:20px;"><h3>${title}</h3><p>${message}</p></div>`,
      })
        .then((result) => {
          if (result?.status && result.status !== 'skipped') {
            return Notification.updateOne(
              { _id: notification._id },
              { $set: { 'channels.email': result.status } }
            );
          }
          return null;
        })
        .catch((err) => {
          logger.warn('Background notification email update failed', { message: err.message });
        });
    }

    return notification;
  } catch (err) {
    if (err.code === 11000) return null; // Duplicate key race caught safely
    logger.warn('Notification dispatch failed', { message: err.message, type });
    return null;
  }
};

export const notifyAllAdmins = async (payload) => {
  try {
    const admins = await User.find({ role: ROLES.ADMIN, accountStatus: 'active' }).select('_id');
    await Promise.all(
      admins.map((admin) =>
        dispatchNotification({
          ...payload,
          recipientId: admin._id,
          dedupeKey: payload.dedupeKey ? `${payload.dedupeKey}:admin:${admin._id}` : undefined,
        })
      )
    );
  } catch (err) {
    logger.warn('Admin notification broadcast failed', { message: err.message });
  }
};
