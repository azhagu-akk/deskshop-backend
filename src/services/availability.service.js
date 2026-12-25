import { SOCKET_EVENTS } from '../constants/index.js';
import { Availability, Workspace } from '../models/index.js';
import { emitToRoom } from '../sockets/index.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/AppError.js';
import {
  buildSlotDate,
  calculateBookingPrice,
  generateTimeSlots,
  hasSlotEnded,
  timeToMinutes,
} from '../utils/booking.utils.js';

export const emitAvailabilityUpdate = async (workspaceId, ownerId, date) => {
  const slots = await getWorkspaceAvailabilityForDate(workspaceId, date);
  const payload = { workspaceId: workspaceId.toString(), date, slots };
  emitToRoom(`workspace:${workspaceId.toString()}`, SOCKET_EVENTS.WORKSPACE_AVAILABILITY_UPDATE, payload);
  if (ownerId) {
    emitToRoom(`owner:${ownerId.toString()}`, SOCKET_EVENTS.WORKSPACE_AVAILABILITY_UPDATE, payload);
  }
  return slots;
};

export const getWorkspaceAvailabilityForDate = async (workspaceId, date) => {
  const workspace = await Workspace.findOne({ _id: workspaceId, isDeleted: false }).select(
    'seatingCapacity operatingHours slotDurationMinutes ownerId'
  );
  if (!workspace) throw notFound('Workspace not found.');

  const dayOfWeek = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const hours = workspace.operatingHours?.find((h) => h.dayOfWeek === dayOfWeek) || {
    openTime: '09:00',
    closeTime: '21:00',
    isClosed: false,
  };

  if (hours.isClosed) {
    return [];
  }

  const baseSlots = generateTimeSlots(
    hours.openTime,
    hours.closeTime,
    workspace.slotDurationMinutes || 60
  );

  const stored = await Availability.find({ workspaceId, date });
  const storedMap = new Map(stored.map((s) => [s.slotStart, s]));

  return baseSlots.map((slot) => {
    const record = storedMap.get(slot.slotStart);
    const totalSeats = record ? record.totalSeats : workspace.seatingCapacity;
    const reservedSeats = record ? record.reservedSeats : 0;
    const blockedSeats = record ? record.blockedSeats : 0;
    const isBlocked = record ? record.isBlocked : false;
    const isEnded = hasSlotEnded(date, slot.slotEnd);
    const availableSeats =
      isBlocked || isEnded ? 0 : Math.max(0, totalSeats - reservedSeats - blockedSeats);

    return {
      _id: record?._id || null,
      date,
      slotStart: slot.slotStart,
      slotEnd: slot.slotEnd,
      totalSeats,
      reservedSeats,
      blockedSeats,
      availableSeats,
      isBlocked,
      isEnded,
      blockReason: record?.blockReason || '',
    };
  });
};

export const checkAvailabilityAndQuote = async ({
  workspaceId,
  date,
  startTime,
  endTime,
  numberOfPersons,
}) => {
  if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    throw badRequest('End time must be after start time.');
  }

  if (hasSlotEnded(date, endTime)) {
    return {
      available: false,
      reason: 'Selected time slot has already ended. Please choose an upcoming time.',
      quote: null,
    };
  }

  const workspace = await Workspace.findOne({ _id: workspaceId, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');

  const persons = Number(numberOfPersons);
  if (persons > workspace.seatingCapacity) {
    return {
      available: false,
      reason: `Requested ${persons} seats exceeds workspace capacity (${workspace.seatingCapacity}).`,
      quote: null,
    };
  }

  const slots = generateTimeSlots(startTime, endTime, workspace.slotDurationMinutes || 60);
  const existing = await Availability.find({
    workspaceId,
    date,
    slotStart: { $in: slots.map((s) => s.slotStart) },
  });
  const map = new Map(existing.map((s) => [s.slotStart, s]));

  for (const s of slots) {
    const rec = map.get(s.slotStart);
    if (!rec) continue;
    const availableSeats = rec.isBlocked
      ? 0
      : Math.max(0, rec.totalSeats - rec.reservedSeats - rec.blockedSeats);
    if (rec.isBlocked || availableSeats < persons) {
      return {
        available: false,
        reason: `Slot ${s.slotStart}–${s.slotEnd} has only ${availableSeats} seat(s) available.`,
        quote: null,
      };
    }
  }

  const durationHours = (timeToMinutes(endTime) - timeToMinutes(startTime)) / 60;
  const quote = calculateBookingPrice({ workspace, durationHours, numberOfPersons: persons });

  return {
    available: true,
    durationHours,
    quote,
  };
};

export const blockAvailabilitySlots = async (ownerUser, workspaceId, payload) => {
  const workspace = await Workspace.findOne({ _id: workspaceId, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');
  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only manage availability for your own workspaces.');
  }

  if (timeToMinutes(payload.endTime) <= timeToMinutes(payload.startTime)) {
    throw badRequest('End time must be after start time.');
  }

  const slots = generateTimeSlots(
    payload.startTime,
    payload.endTime,
    workspace.slotDurationMinutes || 60
  );

  for (const slot of slots) {
    const existing = await Availability.findOne({
      workspaceId,
      date: payload.date,
      slotStart: slot.slotStart,
    });

    if (payload.blockAll) {
      if (existing) {
        if (existing.reservedSeats > 0) {
          throw conflict(
            `Slot ${slot.slotStart}–${slot.slotEnd} already has ${existing.reservedSeats} reserved seat(s).`
          );
        }
        existing.isBlocked = true;
        existing.blockReason = payload.reason || 'Blocked by owner';
        existing.version += 1;
        await existing.save();
      } else {
        await Availability.create({
          workspaceId,
          date: payload.date,
          slotStart: slot.slotStart,
          slotEnd: slot.slotEnd,
          slotStartAt: buildSlotDate(payload.date, slot.slotStart),
          slotEndAt: buildSlotDate(payload.date, slot.slotEnd),
          totalSeats: workspace.seatingCapacity,
          reservedSeats: 0,
          blockedSeats: 0,
          isBlocked: true,
          blockReason: payload.reason || 'Blocked by owner',
        });
      }
    } else {
      const toBlock = Math.max(1, Number(payload.blockedSeats) || 1);
      if (existing) {
        if (existing.reservedSeats + toBlock > existing.totalSeats) {
          throw conflict(`Cannot block ${toBlock} seats in slot ${slot.slotStart}–${slot.slotEnd}.`);
        }
        existing.blockedSeats = toBlock;
        existing.blockReason = payload.reason || 'Maintenance / offline hold';
        existing.version += 1;
        await existing.save();
      } else {
        await Availability.create({
          workspaceId,
          date: payload.date,
          slotStart: slot.slotStart,
          slotEnd: slot.slotEnd,
          slotStartAt: buildSlotDate(payload.date, slot.slotStart),
          slotEndAt: buildSlotDate(payload.date, slot.slotEnd),
          totalSeats: workspace.seatingCapacity,
          reservedSeats: 0,
          blockedSeats: Math.min(toBlock, workspace.seatingCapacity),
          isBlocked: false,
          blockReason: payload.reason || 'Maintenance / offline hold',
        });
      }
    }
  }

  const updatedSlots = await emitAvailabilityUpdate(workspaceId, ownerUser._id, payload.date);
  return updatedSlots;
};

export const unblockAvailabilitySlot = async (ownerUser, workspaceId, slotId) => {
  const workspace = await Workspace.findOne({ _id: workspaceId, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');
  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only manage availability for your own workspaces.');
  }

  const slot = await Availability.findOne({ _id: slotId, workspaceId });
  if (!slot) throw notFound('Availability slot not found.');

  slot.isBlocked = false;
  slot.blockedSeats = 0;
  slot.blockReason = '';
  slot.version += 1;
  await slot.save();

  return emitAvailabilityUpdate(workspaceId, ownerUser._id, slot.date);
};

export const getWorkspaceOccupancy = async (ownerUser, workspaceId, { from, to } = {}) => {
  const workspace = await Workspace.findOne({ _id: workspaceId, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');
  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only inspect occupancy for your own workspaces.');
  }

  const dateFilter = {};
  if (from) dateFilter.$gte = from;
  if (to) dateFilter.$lte = to;

  const filter = { workspaceId, ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}) };
  const slots = await Availability.find(filter).sort({ date: 1, slotStart: 1 });

  const totalSeats = slots.reduce((s, x) => s + x.totalSeats, 0);
  const reservedSeats = slots.reduce((s, x) => s + x.reservedSeats, 0);
  const blockedSeats = slots.reduce((s, x) => s + x.blockedSeats, 0);

  return {
    workspaceId,
    totalSeats,
    reservedSeats,
    blockedSeats,
    availableSeats: Math.max(0, totalSeats - reservedSeats - blockedSeats),
    utilizationPercent:
      totalSeats > 0 ? Math.min(100, Math.round(((reservedSeats + blockedSeats) / totalSeats) * 100)) : 0,
    slots,
  };
};
