import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.js';
import { Notification } from '../models/index.js';
import { notFound } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendSuccess } from '../utils/apiResponse.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filter = { recipientId: req.user._id };
    if (req.query.isRead === 'true') filter.isRead = true;
    if (req.query.isRead === 'false') filter.isRead = false;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ recipientId: req.user._id, isRead: false }),
    ]);

    return sendSuccess(res, {
      message: 'Notifications retrieved.',
      data: { notifications, unreadCount },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    const unreadCount = await Notification.countDocuments({
      recipientId: req.user._id,
      isRead: false,
    });
    return sendSuccess(res, { message: 'Unread count retrieved.', data: { unreadCount } });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany(
      { recipientId: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return sendSuccess(res, { message: 'All notifications marked as read.', data: { unreadCount: 0 } });
  })
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user._id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!notification) throw notFound('Notification not found.');
    return sendSuccess(res, { message: 'Notification marked as read.', data: { notification } });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const deleted = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipientId: req.user._id,
    });
    if (!deleted) throw notFound('Notification not found.');
    return sendSuccess(res, { message: 'Notification deleted.', data: { deleted: true } });
  })
);

export default router;
