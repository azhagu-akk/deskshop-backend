import { MATCH_WEIGHTS, scoreWorkspaceMatch } from '../../src/services/matching.service.js';
import {
  calculateBookingPrice,
  canTransitionBooking,
  generateBookingReference,
  generateTimeSlots,
  hasSlotEnded,
} from '../../src/utils/booking.utils.js';

describe('Phase 9 Rule-Based Smart Matching Engine', () => {
  it('uses exact weights totaling 100%', () => {
    const sum = Object.values(MATCH_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1.0, 5);
    expect(MATCH_WEIGHTS.capacity).toBe(0.25);
    expect(MATCH_WEIGHTS.area).toBe(0.2);
    expect(MATCH_WEIGHTS.budget).toBe(0.2);
    expect(MATCH_WEIGHTS.location).toBe(0.15);
    expect(MATCH_WEIGHTS.amenities).toBe(0.15);
    expect(MATCH_WEIGHTS.workspaceType).toBe(0.05);
  });

  it('scores an ideal workspace match near 100 with explanations', () => {
    const ws = {
      _id: 'ws1',
      name: 'Startup Hub',
      seatingCapacity: 10,
      totalAreaSqFt: 800,
      workspaceType: 'private_cabin',
      environmentTags: ['quiet', 'private'],
      address: { city: 'Bengaluru', state: 'Karnataka' },
      location: { coordinates: [77.6412, 12.9719] },
      pricing: { currency: 'INR', hourlyRate: 400 },
      amenities: [{ _id: 'am1', name: 'Wi-Fi' }, { _id: 'am2', name: 'Parking' }],
    };

    const result = scoreWorkspaceMatch(ws, {
      teamSize: 8,
      requiredAreaSqFt: 650,
      maxBudget: 500,
      preferredCity: 'Bengaluru',
      workspaceType: 'private_cabin',
      requiredAmenities: ['am1', 'am2'],
      expectedEnvironment: ['quiet'],
    });

    expect(result.isHardMatch).toBe(true);
    expect(result.matchScore).toBe(100);
    expect(result.environmentFit).toBe(100);
    expect(result.reasons.length).toBeGreaterThanOrEqual(4);
  });

  it('flags undersized workspaces as alternatives with relaxedConstraints', () => {
    const ws = {
      seatingCapacity: 2,
      totalAreaSqFt: 150,
      workspaceType: 'shared_desk',
      address: { city: 'Pune', state: 'Maharashtra' },
      pricing: { currency: 'INR', hourlyRate: 900 },
      amenities: [],
    };

    const result = scoreWorkspaceMatch(ws, {
      teamSize: 10,
      requiredAreaSqFt: 500,
      maxBudget: 400,
      preferredCity: 'Bengaluru',
      requiredAmenities: ['am1'],
    });

    expect(result.isHardMatch).toBe(false);
    expect(result.relaxedConstraints.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Phase 10–11 Booking Utilities & State Machine', () => {
  it('generates hourly slot buckets accurately', () => {
    const slots = generateTimeSlots('09:00', '12:00', 60);
    expect(slots).toHaveLength(3);
    expect(slots[0]).toEqual({ slotStart: '09:00', slotEnd: '10:00' });
    expect(slots[2]).toEqual({ slotStart: '11:00', slotEnd: '12:00' });
  });

  it('calculates INR hourly and daily pricing with GST accurately', () => {
    const ws = { pricing: { currency: 'INR', hourlyRate: 200, dailyRate: 1200, taxPercent: 18 } };
    const hourlyQuote = calculateBookingPrice({ workspace: ws, durationHours: 2, numberOfPersons: 3 });
    expect(hourlyQuote.unitType).toBe('hourly');
    expect(hourlyQuote.subtotal).toBe(1200);
    expect(hourlyQuote.taxAmount).toBe(216);
    expect(hourlyQuote.totalAmount).toBe(1416);

    const dailyQuote = calculateBookingPrice({ workspace: ws, durationHours: 8, numberOfPersons: 2 });
    expect(dailyQuote.unitType).toBe('daily');
    expect(dailyQuote.subtotal).toBe(2400);
  });

  it('enforces strict booking state transitions', () => {
    expect(canTransitionBooking('pending', 'confirmed')).toBe(true);
    expect(canTransitionBooking('pending', 'rejected')).toBe(true);
    expect(canTransitionBooking('confirmed', 'completed')).toBe(true);
    expect(canTransitionBooking('rejected', 'confirmed')).toBe(false);
    expect(canTransitionBooking('completed', 'cancelled')).toBe(false);
  });

  it('generates unique formatted booking references', () => {
    const ref = generateBookingReference('2026-12-21');
    expect(ref).toMatch(/^CW-20261221-[A-F0-9]{4}$/);
  });

  it('detects ended time slots accurately using IST offset (+05:30)', () => {
    // 2026-12-25 10:15 IST === 2026-12-25T04:45:00.000Z
    const now = new Date('2026-12-25T04:45:00.000Z');
    expect(hasSlotEnded('2026-12-25', '10:00', now, '+05:30')).toBe(true);
    expect(hasSlotEnded('2026-12-25', '10:15', now, '+05:30')).toBe(true);
    expect(hasSlotEnded('2026-12-25', '11:00', now, '+05:30')).toBe(false);
    expect(hasSlotEnded('2026-12-24', '23:00', now, '+05:30')).toBe(true);
    expect(hasSlotEnded('2026-12-26', '09:00', now, '+05:30')).toBe(false);
  });
});
