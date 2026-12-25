import mongoose from 'mongoose';
import {
  BOOKING_STATUS,
  ROLES,
  SOCKET_EVENTS,
  VERIFICATION_STATUS,
} from '../constants/index.js';
import { Availability, Booking, Workspace } from '../models/index.js';
import { emitToRoom } from '../sockets/index.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/AppError.js';
import {
  buildSlotDate,
  calculateBookingPrice,
  canTransitionBooking,
  generateBookingReference,
  generateTimeSlots,
  hasSlotEnded,
  timeToMinutes,
} from '../utils/booking.utils.js';
import { emitAvailabilityUpdate } from './availability.service.js';
import { dispatchNotification, notifyAllAdmins } from './notification.service.js';

const reserveSeatsForBooking = async ({ workspace, bookingDate, startTime, endTime, persons, session }) => {
  const slots = generateTimeSlots(startTime, endTime, workspace.slotDurationMinutes || 60);

  for (const slot of slots) {
    // Ensure inventory record exists
    await Availability.updateOne(
      { workspaceId: workspace._id, date: bookingDate, slotStart: slot.slotStart },
      {
        $setOnInsert: {
          workspaceId: workspace._id,
          date: bookingDate,
          slotStart: slot.slotStart,
          slotEnd: slot.slotEnd,
          slotStartAt: buildSlotDate(bookingDate, slot.slotStart),
          slotEndAt: buildSlotDate(bookingDate, slot.slotEnd),
          totalSeats: workspace.seatingCapacity,
          reservedSeats: 0,
          blockedSeats: 0,
          isBlocked: false,
        },
      },
      { upsert: true, session }
    );

    // Atomic conditional hold preventing concurrent double-booking
    const updated = await Availability.findOneAndUpdate(
      {
        workspaceId: workspace._id,
        date: bookingDate,
        slotStart: slot.slotStart,
        isBlocked: false,
        $expr: {
          $lte: [{ $add: ['$reservedSeats', '$blockedSeats', persons] }, '$totalSeats'],
        },
      },
      {
        $inc: { reservedSeats: persons, version: 1 },
      },
      { new: true, session }
    );

    if (!updated) {
      throw conflict(
        `Slot ${slot.slotStart}–${slot.slotEnd} does not have ${persons} available seat(s).`,
        'SLOT_UNAVAILABLE'
      );
    }
  }
};

const releaseSeatsForBooking = async ({ booking, workspace, session }) => {
  const slots = generateTimeSlots(
    booking.startTime,
    booking.endTime,
    workspace?.slotDurationMinutes || 60
  );

  for (const slot of slots) {
    await Availability.updateOne(
      {
        workspaceId: booking.workspaceId,
        date: booking.bookingDate,
        slotStart: slot.slotStart,
        reservedSeats: { $gte: booking.numberOfPersons },
      },
      {
        $inc: { reservedSeats: -booking.numberOfPersons, version: 1 },
      },
      { session }
    );
  }
};

export const createBooking = async (user, payload) => {
  const { workspaceId, bookingDate, startTime, endTime, numberOfPersons, notes, sourceInquiryId } =
    payload;
  const persons = Math.max(1, Number(numberOfPersons));

  if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    throw badRequest('End time must be after start time.');
  }

  const startAt = buildSlotDate(bookingDate, startTime);
  const endAt = buildSlotDate(bookingDate, endTime);
  if (hasSlotEnded(bookingDate, endTime)) {
    throw badRequest('Cannot create a booking for a time slot that has already ended.');
  }

  const workspace = await Workspace.findOne({
    _id: workspaceId,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
    isDeleted: false,
  });
  if (!workspace) {
    throw notFound('Workspace is not available for booking.');
  }

  if (persons > workspace.seatingCapacity) {
    throw badRequest(
      `Requested ${persons} seat(s) exceeds workspace capacity (${workspace.seatingCapacity}).`
    );
  }

  const durationHours = (timeToMinutes(endTime) - timeToMinutes(startTime)) / 60;
  const pricingSnapshot = calculateBookingPrice({ workspace, durationHours, numberOfPersons: persons });
  const initialStatus = workspace.bookingPolicy?.instantBook
    ? BOOKING_STATUS.CONFIRMED
    : BOOKING_STATUS.PENDING;

  const session = await mongoose.startSession();
  let booking;
  try {
    await session.withTransaction(async () => {
      await reserveSeatsForBooking({
        workspace,
        bookingDate,
        startTime,
        endTime,
        persons,
        session,
      });

      const [created] = await Booking.create(
        [
          {
            bookingReference: generateBookingReference(bookingDate),
            workspaceId: workspace._id,
            userId: user._id,
            ownerId: workspace.ownerId,
            sourceInquiryId: sourceInquiryId || null,
            bookingDate,
            startTime,
            endTime,
            startAt,
            endAt,
            durationHours,
            numberOfPersons: persons,
            pricingSnapshot,
            status: initialStatus,
            confirmedAt: initialStatus === BOOKING_STATUS.CONFIRMED ? new Date() : null,
            notes: notes || '',
            statusHistory: [
              {
                status: initialStatus,
                changedBy: user._id,
                reason: initialStatus === BOOKING_STATUS.CONFIRMED ? 'Instant booking confirmed' : 'Booking requested',
                changedAt: new Date(),
              },
            ],
          },
        ],
        { session }
      );
      booking = created;
    });
  } finally {
    await session.endSession();
  }

  // Emit real-time updates strictly AFTER transaction commits
  await emitAvailabilityUpdate(workspace._id, workspace.ownerId, bookingDate);
  const eventPayload = {
    bookingId: booking._id,
    bookingReference: booking.bookingReference,
    workspaceId: workspace._id,
    status: booking.status,
    numberOfPersons: booking.numberOfPersons,
    bookingDate: booking.bookingDate,
    startTime: booking.startTime,
    endTime: booking.endTime,
  };
  emitToRoom(`owner:${workspace.ownerId.toString()}`, SOCKET_EVENTS.BOOKING_CREATED, eventPayload);
  emitToRoom(`user:${user._id.toString()}`, SOCKET_EVENTS.BOOKING_CREATED, eventPayload);
  emitToRoom('admin:monitor', SOCKET_EVENTS.BOOKING_CREATED, eventPayload);

  // Deduplicated notifications (owner + user + admins) — never block or fail a committed booking
  await Promise.allSettled([
    dispatchNotification({
      recipientId: workspace.ownerId,
      type: 'booking_request',
      title: 'New Booking Request',
      message: `${user.name} requested ${persons} seat(s) at ${workspace.name} on ${bookingDate} (${startTime}–${endTime}).`,
      entityType: 'booking',
      entityId: booking._id,
      dedupeKey: `booking_request:${booking._id}`,
      emailSubject: `New booking request ${booking.bookingReference}`,
    }),
    dispatchNotification({
      recipientId: user._id,
      type: initialStatus === BOOKING_STATUS.CONFIRMED ? 'booking_approved' : 'booking_request',
      title:
        initialStatus === BOOKING_STATUS.CONFIRMED
          ? 'Booking Confirmed'
          : 'Booking Request Submitted',
      message: `Your booking ${booking.bookingReference} for ${workspace.name} is ${booking.status}.`,
      entityType: 'booking',
      entityId: booking._id,
      dedupeKey: `booking_user_init:${booking._id}`,
    }),
    notifyAllAdmins({
      type: 'booking_request',
      title: 'New Platform Booking',
      message: `${booking.bookingReference}: ${persons} seat(s) at ${workspace.name} on ${bookingDate}.`,
      entityType: 'booking',
      entityId: booking._id,
      dedupeKey: `booking_monitor:${booking._id}`,
    }),
  ]);

  return booking.populate('workspaceId', 'name slug address.city workspaceType images pricing');
};

export const transitionBookingStatus = async ({ bookingId, actor, targetStatus, reason = '' }) => {
  const existing = await Booking.findById(bookingId);
  if (!existing) throw notFound('Booking not found.');

  const isOwner = existing.ownerId.toString() === actor._id.toString();
  const isBooker = existing.userId.toString() === actor._id.toString();
  const isAdmin = actor.role === ROLES.ADMIN;

  if (targetStatus === BOOKING_STATUS.APPROVED || targetStatus === BOOKING_STATUS.CONFIRMED) {
    if (!isOwner && !isAdmin) throw forbidden('Only the workspace owner can approve bookings.');
  } else if (targetStatus === BOOKING_STATUS.REJECTED) {
    if (!isOwner && !isAdmin) throw forbidden('Only the workspace owner can reject bookings.');
  } else if (targetStatus === BOOKING_STATUS.CANCELLED) {
    if (!isBooker && !isOwner && !isAdmin) {
      throw forbidden('You cannot cancel this booking.');
    }
  } else if (targetStatus === BOOKING_STATUS.COMPLETED) {
    if (!isOwner && !isAdmin) throw forbidden('Only the owner or admin can mark completed.');
  }

  if (!canTransitionBooking(existing.status, targetStatus)) {
    throw conflict(
      `Invalid booking state transition from "${existing.status}" to "${targetStatus}".`,
      'INVALID_STATE_TRANSITION'
    );
  }

  const workspace = await Workspace.findById(existing.workspaceId);
  const shouldReleaseSeats =
    targetStatus === BOOKING_STATUS.REJECTED || targetStatus === BOOKING_STATUS.CANCELLED;

  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const updateDoc = {
        status: targetStatus,
        ...(targetStatus === BOOKING_STATUS.CONFIRMED ? { confirmedAt: new Date() } : {}),
        ...(targetStatus === BOOKING_STATUS.COMPLETED ? { completedAt: new Date() } : {}),
        ...(targetStatus === BOOKING_STATUS.CANCELLED
          ? { cancelledAt: new Date(), cancellationReason: reason }
          : {}),
        ...(targetStatus === BOOKING_STATUS.REJECTED ? { rejectionReason: reason } : {}),
        ...(shouldReleaseSeats ? { seatHoldReleased: true } : {}),
      };

      updated = await Booking.findOneAndUpdate(
        {
          _id: existing._id,
          status: existing.status,
          ...(shouldReleaseSeats ? { seatHoldReleased: false } : {}),
        },
        {
          $set: updateDoc,
          $push: {
            statusHistory: {
              status: targetStatus,
              changedBy: actor._id,
              reason,
              changedAt: new Date(),
            },
          },
        },
        { new: true, session }
      );

      if (!updated) {
        throw conflict('Booking was modified concurrently. Please refresh and retry.');
      }

      if (shouldReleaseSeats) {
        await releaseSeatsForBooking({ booking: updated, workspace, session });
      }
    });
  } finally {
    await session.endSession();
  }

  if (shouldReleaseSeats) {
    await emitAvailabilityUpdate(updated.workspaceId, updated.ownerId, updated.bookingDate);
  }

  const socketEventMap = {
    [BOOKING_STATUS.CONFIRMED]: SOCKET_EVENTS.BOOKING_APPROVED,
    [BOOKING_STATUS.REJECTED]: SOCKET_EVENTS.BOOKING_REJECTED,
    [BOOKING_STATUS.CANCELLED]: SOCKET_EVENTS.BOOKING_CANCELLED,
  };

  if (socketEventMap[targetStatus]) {
    const payload = {
      bookingId: updated._id,
      bookingReference: updated.bookingReference,
      workspaceId: updated.workspaceId,
      status: updated.status,
      reason,
    };
    emitToRoom(`user:${updated.userId.toString()}`, socketEventMap[targetStatus], payload);
    emitToRoom(`owner:${updated.ownerId.toString()}`, socketEventMap[targetStatus], payload);
    emitToRoom('admin:monitor', socketEventMap[targetStatus], payload);
  }

  const notifyRecipient = isBooker ? updated.ownerId : updated.userId;
  const notifTypeMap = {
    [BOOKING_STATUS.CONFIRMED]: 'booking_approved',
    [BOOKING_STATUS.REJECTED]: 'booking_rejected',
    [BOOKING_STATUS.CANCELLED]: 'booking_cancelled',
    [BOOKING_STATUS.COMPLETED]: 'booking_completed',
  };

  await dispatchNotification({
    recipientId: notifyRecipient,
    type: notifTypeMap[targetStatus] || 'system',
    title: `Booking ${targetStatus}`,
    message: `Booking ${updated.bookingReference} has been marked ${targetStatus}.${reason ? ` Reason: ${reason}` : ''}`,
    entityType: 'booking',
    entityId: updated._id,
    dedupeKey: `booking:${updated._id}:${targetStatus}`,
    emailSubject: `Booking ${updated.bookingReference} — ${targetStatus}`,
  });

  return updated;
};

export const listBookingsForOwner = async (ownerId, { status, workspaceId, from, to, page = 1, limit = 10 }) => {
  const filter = { ownerId };
  if (status && Object.values(BOOKING_STATUS).includes(status)) filter.status = status;
  if (workspaceId) filter.workspaceId = workspaceId;
  if (from || to) {
    filter.bookingDate = {};
    if (from) filter.bookingDate.$gte = from;
    if (to) filter.bookingDate.$lte = to;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'name email phone')
      .populate('workspaceId', 'name address.city workspaceType'),
    Booking.countDocuments(filter),
  ]);

  return { items, total, page, limit };
};

export const getBookingById = async (bookingId, requester) => {
  const booking = await Booking.findById(bookingId)
    .populate('workspaceId', 'name slug address workspaceType images pricing bookingPolicy')
    .populate('userId', 'name email phone')
    .populate('ownerId', 'name email phone');

  if (!booking) throw notFound('Booking not found.');

  const isParticipant =
    booking.userId._id.toString() === requester._id.toString() ||
    booking.ownerId._id.toString() === requester._id.toString();

  if (!isParticipant && requester.role !== ROLES.ADMIN) {
    throw forbidden('You do not have permission to view this booking.');
  }

  return booking;
};
