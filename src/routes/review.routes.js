import mongoose from 'mongoose';
import { Router } from 'express';
import { BOOKING_STATUS, REVIEW_STATUS, ROLES } from '../constants/index.js';
import { authorize, requireAuth, requireVerifiedOwner } from '../middlewares/auth.js';
import { reviewImagesUpload } from '../middlewares/upload.js';
import { Booking, Review, Workspace } from '../models/index.js';
import { dispatchNotification } from '../services/notification.service.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/AppError.js';
import { uploadBufferToCloudinary } from '../utils/cloudinaryUpload.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendCreated, sendSuccess } from '../utils/apiResponse.js';

const router = Router();

export const recalculateWorkspaceRating = async (workspaceId) => {
  const objId = new mongoose.Types.ObjectId(workspaceId);
  const stats = await Review.aggregate([
    { $match: { workspaceId: objId, status: REVIEW_STATUS.PUBLISHED } },
    {
      $group: {
        _id: '$rating',
        count: { $sum: 1 },
      },
    },
  ]);

  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let totalCount = 0;
  let weightedSum = 0;

  for (const row of stats) {
    breakdown[row._id] = row.count;
    totalCount += row.count;
    weightedSum += row._id * row.count;
  }

  const average = totalCount > 0 ? Math.round((weightedSum / totalCount) * 10) / 10 : 0;

  await Workspace.findByIdAndUpdate(workspaceId, {
    $set: {
      ratingSummary: { average, count: totalCount, breakdown },
    },
  });
};

router.get(
  '/workspace/:workspaceId',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const filter = { workspaceId: req.params.workspaceId, status: REVIEW_STATUS.PUBLISHED };
    if (req.query.rating) filter.rating = Number(req.query.rating);

    const sortMap = {
      newest: { createdAt: -1 },
      highest: { rating: -1, createdAt: -1 },
      lowest: { rating: 1, createdAt: -1 },
    };

    const [items, total] = await Promise.all([
      Review.find(filter)
        .sort(sortMap[req.query.sort] || sortMap.newest)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name avatar'),
      Review.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Workspace reviews retrieved.',
      data: { reviews: items },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.use(requireAuth);

router.post(
  '/',
  authorize(ROLES.USER),
  reviewImagesUpload.array('images', 5),
  asyncHandler(async (req, res) => {
    const { bookingId, rating, title, comment } = req.body;
    const numericRating = Number(rating);
    if (!bookingId || numericRating < 1 || numericRating > 5 || !comment || comment.trim().length < 10) {
      throw badRequest('bookingId, rating (1-5), and comment (min 10 chars) are required.');
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) throw notFound('Booking not found.');
    if (booking.userId.toString() !== req.user._id.toString()) {
      throw forbidden('You can only review your own completed bookings.');
    }
    if (booking.status !== BOOKING_STATUS.COMPLETED) {
      throw badRequest('Only completed bookings are eligible for reviews.');
    }
    if (booking.hasReview) {
      throw conflict('You have already reviewed this booking.');
    }

    const images = [];
    for (const file of req.files || []) {
      const up = await uploadBufferToCloudinary(file.buffer, {
        folder: `coworking/reviews/${booking.workspaceId}`,
        resourceType: 'image',
      });
      images.push({ url: up.url, publicId: up.publicId });
    }

    const review = await Review.create({
      workspaceId: booking.workspaceId,
      bookingId: booking._id,
      userId: req.user._id,
      ownerId: booking.ownerId,
      rating: numericRating,
      title: title || '',
      comment: comment.trim(),
      images,
      status: REVIEW_STATUS.PUBLISHED,
    });

    booking.hasReview = true;
    await booking.save();
    await recalculateWorkspaceRating(booking.workspaceId);

    await dispatchNotification({
      recipientId: booking.ownerId,
      type: 'review_received',
      title: 'New Customer Review',
      message: `${req.user.name} left a ${numericRating}-star review.`,
      entityType: 'review',
      entityId: review._id,
      dedupeKey: `review_received:${review._id}`,
    });

    return sendCreated(res, { message: 'Review submitted.', data: { review } });
  })
);

router.patch(
  '/:id',
  authorize(ROLES.USER),
  asyncHandler(async (req, res) => {
    const review = await Review.findOne({ _id: req.params.id, userId: req.user._id });
    if (!review) throw notFound('Review not found.');

    if (req.body.rating !== undefined) review.rating = Number(req.body.rating);
    if (req.body.title !== undefined) review.title = req.body.title;
    if (req.body.comment !== undefined) review.comment = req.body.comment;
    review.editedAt = new Date();
    await review.save();
    await recalculateWorkspaceRating(review.workspaceId);

    return sendSuccess(res, { message: 'Review updated.', data: { review } });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const review = await Review.findById(req.params.id);
    if (!review) throw notFound('Review not found.');
    if (review.userId.toString() !== req.user._id.toString() && req.user.role !== ROLES.ADMIN) {
      throw forbidden('Not authorized to delete this review.');
    }
    const wsId = review.workspaceId;
    await review.deleteOne();
    await recalculateWorkspaceRating(wsId);
    return sendSuccess(res, { message: 'Review deleted.', data: { deleted: true } });
  })
);

router.post(
  '/:id/reply',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const { message } = req.body;
    if (!message || !message.trim()) throw badRequest('Reply message is required.');
    const review = await Review.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!review) throw notFound('Review not found.');

    review.ownerReply = { message: message.trim(), repliedAt: new Date() };
    await review.save();
    return sendSuccess(res, { message: 'Reply posted.', data: { review } });
  })
);

router.post(
  '/:id/report',
  asyncHandler(async (req, res) => {
    const { reason } = req.body;
    if (!reason || !reason.trim()) throw badRequest('Report reason is required.');
    const review = await Review.findById(req.params.id);
    if (!review) throw notFound('Review not found.');

    review.reports.push({ reportedBy: req.user._id, reason: reason.trim(), createdAt: new Date() });
    review.reportCount = review.reports.length;
    if (review.status === REVIEW_STATUS.PUBLISHED) {
      review.status = REVIEW_STATUS.FLAGGED;
    }
    await review.save();

    return sendSuccess(res, { message: 'Review reported for moderation.', data: { review } });
  })
);

export default router;
