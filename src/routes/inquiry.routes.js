import { Router } from 'express';
import { INQUIRY_STATUS, ROLES, SOCKET_EVENTS } from '../constants/index.js';
import { authorize, requireAuth, requireVerifiedOwner } from '../middlewares/auth.js';
import { Inquiry, Workspace } from '../models/index.js';
import { emitToRoom } from '../sockets/index.js';
import { createBooking } from '../services/booking.service.js';
import { dispatchNotification } from '../services/notification.service.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendCreated, sendSuccess } from '../utils/apiResponse.js';

const router = Router();
router.use(requireAuth);

router.post(
  '/',
  authorize(ROLES.USER),
  asyncHandler(async (req, res) => {
    const { workspaceId, subject, message, requestedDate, teamSize, budget } = req.body;
    if (!workspaceId || !subject || !message) {
      throw badRequest('workspaceId, subject, and message are required.');
    }
    const workspace = await Workspace.findOne({ _id: workspaceId, isDeleted: false });
    if (!workspace) throw notFound('Workspace not found.');

    const inquiry = await Inquiry.create({
      workspaceId: workspace._id,
      userId: req.user._id,
      ownerId: workspace.ownerId,
      subject,
      message,
      requestedDate: requestedDate || '',
      teamSize: teamSize || null,
      budget: budget || null,
      status: INQUIRY_STATUS.OPEN,
    });

    emitToRoom(`owner:${workspace.ownerId.toString()}`, SOCKET_EVENTS.INQUIRY_RECEIVED, {
      inquiryId: inquiry._id,
      workspaceId: workspace._id,
      subject: inquiry.subject,
      status: inquiry.status,
    });

    await dispatchNotification({
      recipientId: workspace.ownerId,
      type: 'inquiry_received',
      title: 'New Workspace Inquiry',
      message: `${req.user.name} inquired about ${workspace.name}: "${subject}"`,
      entityType: 'inquiry',
      entityId: inquiry._id,
      dedupeKey: `inquiry_received:${inquiry._id}`,
      emailSubject: `New inquiry for ${workspace.name}`,
    });

    return sendCreated(res, { message: 'Inquiry sent successfully.', data: { inquiry } });
  })
);

router.get(
  '/me',
  authorize(ROLES.USER),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const filter = { userId: req.user._id };
    if (req.query.status) filter.status = req.query.status;

    const [items, total] = await Promise.all([
      Inquiry.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('workspaceId', 'name address.city images')
        .populate('ownerId', 'name email'),
      Inquiry.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Inquiries retrieved.',
      data: { inquiries: items },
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
    const filter = { ownerId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.workspaceId) filter.workspaceId = req.query.workspaceId;

    const [items, total] = await Promise.all([
      Inquiry.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('workspaceId', 'name address.city')
        .populate('userId', 'name email phone'),
      Inquiry.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Owner inquiries retrieved.',
      data: { inquiries: items },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const inquiry = await Inquiry.findById(req.params.id)
      .populate('workspaceId', 'name address.city workspaceType pricing')
      .populate('userId', 'name email phone')
      .populate('ownerId', 'name email phone');
    if (!inquiry) throw notFound('Inquiry not found.');

    const isParticipant =
      inquiry.userId._id.toString() === req.user._id.toString() ||
      inquiry.ownerId._id.toString() === req.user._id.toString();
    if (!isParticipant && req.user.role !== ROLES.ADMIN) {
      throw forbidden('Not authorized to view this inquiry.');
    }
    return sendSuccess(res, { message: 'Inquiry retrieved.', data: { inquiry } });
  })
);

router.post(
  '/:id/reply',
  asyncHandler(async (req, res) => {
    const { message } = req.body;
    if (!message || !message.trim()) throw badRequest('Reply message is required.');

    const inquiry = await Inquiry.findById(req.params.id);
    if (!inquiry) throw notFound('Inquiry not found.');

    const isOwner = inquiry.ownerId.toString() === req.user._id.toString();
    const isUser = inquiry.userId.toString() === req.user._id.toString();
    if (!isOwner && !isUser && req.user.role !== ROLES.ADMIN) {
      throw forbidden('Not authorized to reply to this inquiry.');
    }

    inquiry.replies.push({
      senderId: req.user._id,
      senderRole: req.user.role,
      message: message.trim(),
      createdAt: new Date(),
    });
    if (isOwner) inquiry.status = INQUIRY_STATUS.RESPONDED;
    await inquiry.save();

    const recipientId = isOwner ? inquiry.userId : inquiry.ownerId;
    emitToRoom(`user:${recipientId.toString()}`, SOCKET_EVENTS.INQUIRY_RESPONDED, {
      inquiryId: inquiry._id,
      status: inquiry.status,
    });

    await dispatchNotification({
      recipientId,
      type: 'inquiry_response',
      title: 'New Reply on Inquiry',
      message: `${req.user.name} replied to "${inquiry.subject}".`,
      entityType: 'inquiry',
      entityId: inquiry._id,
      emailSubject: `Reply: ${inquiry.subject}`,
    });

    return sendSuccess(res, { message: 'Reply posted.', data: { inquiry } });
  })
);

router.patch(
  '/:id/status',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!Object.values(INQUIRY_STATUS).includes(status)) {
      throw badRequest('Invalid inquiry status.');
    }
    const inquiry = await Inquiry.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user._id },
      { status },
      { new: true }
    );
    if (!inquiry) throw notFound('Inquiry not found.');
    return sendSuccess(res, { message: 'Inquiry status updated.', data: { inquiry } });
  })
);

router.post(
  '/:id/convert-to-booking',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const inquiry = await Inquiry.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!inquiry) throw notFound('Inquiry not found.');
    if (inquiry.convertedBookingId) {
      throw conflict('This inquiry has already been converted to a booking.');
    }

    const booking = await createBooking(
      { _id: inquiry.userId, name: 'Member' },
      {
        workspaceId: inquiry.workspaceId.toString(),
        bookingDate: req.body.bookingDate,
        startTime: req.body.startTime,
        endTime: req.body.endTime,
        numberOfPersons: req.body.numberOfPersons || inquiry.teamSize || 1,
        notes: `Converted from inquiry: ${inquiry.subject}`,
        sourceInquiryId: inquiry._id,
      }
    );

    inquiry.convertedBookingId = booking._id;
    inquiry.status = INQUIRY_STATUS.CLOSED;
    await inquiry.save();

    return sendCreated(res, {
      message: 'Inquiry converted to booking request.',
      data: { booking, inquiry },
    });
  })
);

export default router;
