import crypto from 'crypto';

export const timeToMinutes = (hhmm = '00:00') => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
};

export const minutesToTime = (mins = 0) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const buildSlotDate = (dateStr, hhmm) => new Date(`${dateStr}T${hhmm}:00.000Z`);

export const DEFAULT_TZ_OFFSET = process.env.BUSINESS_TZ_OFFSET || '+05:30';

export const buildZonedSlotDate = (dateStr, hhmm, tzOffset = DEFAULT_TZ_OFFSET) =>
  new Date(`${dateStr}T${hhmm}:00${tzOffset}`);

export const hasSlotEnded = (dateStr, endTime, now = new Date(), tzOffset = DEFAULT_TZ_OFFSET) => {
  if (!dateStr || !endTime) return false;
  const endInstant = buildZonedSlotDate(dateStr, endTime, tzOffset);
  if (Number.isNaN(endInstant.getTime())) return false;
  return endInstant.getTime() <= now.getTime();
};

export const generateTimeSlots = (startTime, endTime, stepMinutes = 60) => {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  const slots = [];
  for (let t = start; t < end; t += stepMinutes) {
    const next = Math.min(t + stepMinutes, end);
    if (next > t) {
      slots.push({
        slotStart: minutesToTime(t),
        slotEnd: minutesToTime(next),
      });
    }
  }
  return slots;
};

export const generateBookingReference = (dateStr = new Date().toISOString().slice(0, 10)) => {
  const compactDate = dateStr.replace(/-/g, '');
  const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CW-${compactDate}-${randomPart}`;
};

export const calculateBookingPrice = ({ workspace, durationHours, numberOfPersons }) => {
  const pricing = workspace.pricing || {};
  const currency = pricing.currency || 'INR';
  const taxPercent = Number(pricing.taxPercent ?? 18);

  let unitType = 'hourly';
  let unitRate = Number(pricing.hourlyRate || 0);

  if (durationHours >= 8 && pricing.dailyRate != null && pricing.dailyRate > 0) {
    unitType = 'daily';
    unitRate = Number(pricing.dailyRate);
    const days = Math.ceil(durationHours / 8);
    const subtotal = Math.round(unitRate * days * numberOfPersons);
    const taxAmount = Math.round((subtotal * taxPercent) / 100);
    return {
      unitType,
      unitRate,
      subtotal,
      taxPercent,
      taxAmount,
      totalAmount: subtotal + taxAmount,
      currency,
    };
  }

  if (!unitRate && pricing.dailyRate != null) {
    unitRate = Math.round(pricing.dailyRate / 8);
  } else if (!unitRate && pricing.monthlyRate != null) {
    unitRate = Math.round(pricing.monthlyRate / 160);
  }

  const subtotal = Math.round(unitRate * durationHours * numberOfPersons);
  const taxAmount = Math.round((subtotal * taxPercent) / 100);

  return {
    unitType,
    unitRate,
    subtotal,
    taxPercent,
    taxAmount,
    totalAmount: subtotal + taxAmount,
    currency,
  };
};

export const ALLOWED_BOOKING_TRANSITIONS = Object.freeze({
  pending: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['cancelled', 'completed'],
  rejected: [],
  cancelled: [],
  completed: [],
});

export const canTransitionBooking = (fromStatus, toStatus) =>
  (ALLOWED_BOOKING_TRANSITIONS[fromStatus] || []).includes(toStatus);
