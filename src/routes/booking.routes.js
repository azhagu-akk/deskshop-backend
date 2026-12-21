import { Router } from 'express';
import { z } from 'zod';
import { BOOKING_STATUS, ROLES } from '../constants/index.js';
import { authorize, requireAuth, requireVerifiedOwner } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import * as bookingService from '../services/booking.service.js';
import * as userService from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendCreated, sendSuccess } from '../utils/apiResponse.js';

const router = Router();

const createBookingSchema = {
  body: z.object({
    workspaceId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid workspace ID.'),
    bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD.'),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:mm.'),
    endTime: z.string().regex(/^\d{2}:\d{2}$/, 'End time must be HH:mm.'),
    numberOfPersons: z.coerce.number().int().min(1).max(500),
    notes: z.string().trim().max(1000).optional().default(''),
    sourceInquiryId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  }),
};

router.use(requireAuth);

router.post(
  '/',
  authorize(ROLES.USER),
  validate(createBookingSchema),
  asyncHandler(async (req, res) => {
    const booking = await bookingService.createBooking(req.user, req.body);
    return sendCreated(res, { message: 'Booking submitted successfully.', data: { booking } });
  })
);

router.get(
  '/me',
  authorize(ROLES.USER),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, total } = await userService.getUserBookingsHistory(req.user._id, {
      page,
      limit,
      status: req.query.status,
    });
    return sendSuccess(res, {
      message: 'Bookings retrieved.',
      data: { bookings: items },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/owner',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, total } = await bookingService.listBookingsForOwner(req.user._id, {
      status: req.query.status,
      workspaceId: req.query.workspaceId,
      from: req.query.from,
      to: req.query.to,
      page,
      limit,
    });
    return sendSuccess(res, {
      message: 'Owner bookings retrieved.',
      data: { bookings: items },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const booking = await bookingService.getBookingById(req.params.id, req.user);
    return sendSuccess(res, { message: 'Booking details retrieved.', data: { booking } });
  })
);

router.patch(
  '/:id/approve',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const booking = await bookingService.transitionBookingStatus({
      bookingId: req.params.id,
      actor: req.user,
      targetStatus: BOOKING_STATUS.CONFIRMED,
      reason: req.body?.note || 'Approved by owner',
    });
    return sendSuccess(res, { message: 'Booking approved.', data: { booking } });
  })
);

router.patch(
  '/:id/reject',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const booking = await bookingService.transitionBookingStatus({
      bookingId: req.params.id,
      actor: req.user,
      targetStatus: BOOKING_STATUS.REJECTED,
      reason: req.body?.reason || 'Rejected by owner',
    });
    return sendSuccess(res, { message: 'Booking rejected.', data: { booking } });
  })
);

router.patch(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const booking = await bookingService.transitionBookingStatus({
      bookingId: req.params.id,
      actor: req.user,
      targetStatus: BOOKING_STATUS.CANCELLED,
      reason: req.body?.reason || 'Cancelled by requester',
    });
    return sendSuccess(res, { message: 'Booking cancelled.', data: { booking } });
  })
);

router.patch(
  '/:id/complete',
  authorize(ROLES.OWNER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const booking = await bookingService.transitionBookingStatus({
      bookingId: req.params.id,
      actor: req.user,
      targetStatus: BOOKING_STATUS.COMPLETED,
      reason: 'Marked completed',
    });
    return sendSuccess(res, { message: 'Booking marked as completed.', data: { booking } });
  })
);

export default router;
