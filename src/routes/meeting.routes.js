import { Router } from 'express';
import { MEETING_STATUS, ROLES, SOCKET_EVENTS } from '../constants/index.js';
import { authorize, requireAuth, requireVerifiedOwner } from '../middlewares/auth.js';
import { MeetingRequest, Workspace } from '../models/index.js';
import { emitToRoom } from '../sockets/index.js';
import { dispatchNotification } from '../services/notification.service.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';
import { generateTimeSlots } from '../utils/booking.utils.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendCreated, sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get(
  '/slots/:workspaceId',
  asyncHandler(async (req, res) => {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const allSlots = generateTimeSlots('10:00', '18:00', 60);
    const booked = await MeetingRequest.find({
      workspaceId: req.params.workspaceId,
      meetingDate: date,
      status: { $in: [MEETING_STATUS.PENDING, MEETING_STATUS.APPROVED] },
    }).select('startTime');
    const bookedSet = new Set(booked.map((m) => m.startTime));

    return sendSuccess(res, {
      message: 'Meeting slots retrieved.',
      data: {
        date,
        slots: allSlots.map((s) => ({ ...s, available: !bookedSet.has(s.slotStart) })),
      },
    });
  })
);

router.use(requireAuth);

router.post(
  '/',
  authorize(ROLES.USER),
  asyncHandler(async (req, res) => {
    const { workspaceId, meetingDate, startTime, endTime, meetingMode, expectations, notes } =
      req.body;
    if (!workspaceId || !meetingDate || !startTime || !endTime) {
      throw badRequest('workspaceId, meetingDate, startTime, and endTime are required.');
    }

    const workspace = await Workspace.findOne({ _id: workspaceId, isDeleted: false });
    if (!workspace) throw notFound('Workspace not found.');

    const meeting = await MeetingRequest.create({
      workspaceId: workspace._id,
      userId: req.user._id,
      ownerId: workspace.ownerId,
      meetingDate,
      startTime,
      endTime,
      meetingMode: meetingMode || 'in_person',
      expectations: expectations || {},
      notes: notes || '',
      status: MEETING_STATUS.PENDING,
    });

    emitToRoom(`owner:${workspace.ownerId.toString()}`, SOCKET_EVENTS.MEETING_UPDATED, {
      meetingId: meeting._id,
      status: meeting.status,
    });

    await dispatchNotification({
      recipientId: workspace.ownerId,
      type: 'meeting_request',
      title: 'New Meeting Request',
      message: `${req.user.name} requested a ${meeting.meetingMode.replace('_', ' ')} meeting at ${workspace.name} on ${meetingDate} (${startTime}).`,
      entityType: 'meeting',
      entityId: meeting._id,
      dedupeKey: `meeting_request:${meeting._id}`,
      emailSubject: `Meeting request for ${workspace.name}`,
    });

    return sendCreated(res, { message: 'Meeting request submitted.', data: { meeting } });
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
      MeetingRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('workspaceId', 'name address.city'),
      MeetingRequest.countDocuments(filter),
    ]);
    return sendSuccess(res, {
      message: 'Meetings retrieved.',
      data: { meetings: items },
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

    const [items, total] = await Promise.all([
      MeetingRequest.find(filter)
        .sort({ meetingDate: 1, startTime: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('workspaceId', 'name address.city')
        .populate('userId', 'name email phone'),
      MeetingRequest.countDocuments(filter),
    ]);
    return sendSuccess(res, {
      message: 'Owner meetings retrieved.',
      data: { meetings: items },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

const updateMeetingStatus = (targetStatus) =>
  asyncHandler(async (req, res) => {
    const meeting = await MeetingRequest.findById(req.params.id);
    if (!meeting) throw notFound('Meeting request not found.');

    const isOwner = meeting.ownerId.toString() === req.user._id.toString();
    const isUser = meeting.userId.toString() === req.user._id.toString();

    if (
      (targetStatus === MEETING_STATUS.APPROVED || targetStatus === MEETING_STATUS.REJECTED) &&
      !isOwner
    ) {
      throw forbidden('Only the space owner can approve or reject meetings.');
    }
    if (targetStatus === MEETING_STATUS.CANCELLED && !isOwner && !isUser) {
      throw forbidden('Not authorized to cancel this meeting.');
    }

    meeting.status = targetStatus;
    if (req.body?.responseNote) meeting.responseNote = req.body.responseNote;
    if (req.body?.meetingLink) meeting.meetingLink = req.body.meetingLink;
    await meeting.save();

    const recipientId = isOwner ? meeting.userId : meeting.ownerId;
    emitToRoom(`user:${meeting.userId.toString()}`, SOCKET_EVENTS.MEETING_UPDATED, {
      meetingId: meeting._id,
      status: meeting.status,
    });
    emitToRoom(`owner:${meeting.ownerId.toString()}`, SOCKET_EVENTS.MEETING_UPDATED, {
      meetingId: meeting._id,
      status: meeting.status,
    });

    await dispatchNotification({
      recipientId,
      type:
        targetStatus === MEETING_STATUS.APPROVED
          ? 'meeting_confirmation'
          : targetStatus === MEETING_STATUS.REJECTED
            ? 'meeting_rejected'
            : 'system',
      title: `Meeting ${targetStatus}`,
      message: `Your meeting on ${meeting.meetingDate} at ${meeting.startTime} is now ${targetStatus}.`,
      entityType: 'meeting',
      entityId: meeting._id,
      dedupeKey: `meeting:${meeting._id}:${targetStatus}`,
      emailSubject: `Meeting update — ${targetStatus}`,
    });

    return sendSuccess(res, { message: `Meeting ${targetStatus}.`, data: { meeting } });
  });

router.patch('/:id/approve', requireVerifiedOwner, updateMeetingStatus(MEETING_STATUS.APPROVED));
router.patch('/:id/reject', requireVerifiedOwner, updateMeetingStatus(MEETING_STATUS.REJECTED));
router.patch('/:id/cancel', updateMeetingStatus(MEETING_STATUS.CANCELLED));

export default router;
