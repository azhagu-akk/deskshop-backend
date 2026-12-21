import mongoose from 'mongoose';
import * as models from '../../src/models/index.js';

describe('Phase 3 Mongoose Schema Integrity', () => {
  it('exports all 13 core models and 2 supporting config models', () => {
    const expected = [
      'User',
      'SpaceOwnerProfile',
      'Workspace',
      'Amenity',
      'Booking',
      'Availability',
      'Inquiry',
      'MeetingRequest',
      'Notification',
      'Review',
      'Favorite',
      'RefreshToken',
      'AuditLog',
      'WorkspaceCategory',
      'PlatformSetting',
    ];

    for (const modelName of expected) {
      expect(models[modelName]).toBeDefined();
      expect(models[modelName].modelName).toBe(modelName);
    }
  });

  it('validates User required fields and strips sensitive fields from JSON', () => {
    const user = new models.User({
      name: 'Test User',
      email: 'USER@Example.com',
      passwordHash: 'hashed_secret',
      emailVerificationTokenHash: 'token_secret',
      failedLoginAttempts: 3,
    });

    const err = user.validateSync();
    expect(err).toBeUndefined();
    expect(user.email).toBe('user@example.com');
    expect(user.role).toBe('user');

    const json = user.toJSON();
    expect(json.passwordHash).toBeUndefined();
    expect(json.emailVerificationTokenHash).toBeUndefined();
    expect(json.failedLoginAttempts).toBeUndefined();
  });

  it('defaults Workspace to INR, pending verification, unpublished, instantBook false', () => {
    const ws = new models.Workspace({
      ownerId: new mongoose.Types.ObjectId(),
      ownerProfileId: new mongoose.Types.ObjectId(),
      name: 'Indiranagar Studio',
      slug: 'indiranagar-studio',
      description: 'Bright modern coworking studio with ergonomic seating and fiber internet.',
      categoryId: new mongoose.Types.ObjectId(),
      workspaceType: 'shared_desk',
      address: { street: '100 Feet Road', city: 'Bengaluru', state: 'Karnataka' },
      location: {
        address: '100 Feet Road',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        coordinates: { type: 'Point', coordinates: [77.6412, 12.9719] },
      },
      totalAreaSqFt: 1200,
      seatingCapacity: 25,
      pricing: { hourlyRate: 250 },
    });

    const err = ws.validateSync();
    expect(err).toBeUndefined();
    expect(ws.pricing.currency).toBe('INR');
    expect(ws.verificationStatus).toBe('pending');
    expect(ws.isPublished).toBe(false);
    expect(ws.bookingPolicy.instantBook).toBe(false);
  });

  it('computes Availability virtual availableSeats accurately', () => {
    const slot = new models.Availability({
      workspaceId: new mongoose.Types.ObjectId(),
      date: '2026-12-22',
      slotStart: '10:00',
      slotEnd: '11:00',
      slotStartAt: new Date('2026-12-22T04:30:00Z'),
      slotEndAt: new Date('2026-12-22T05:30:00Z'),
      totalSeats: 20,
      reservedSeats: 6,
      blockedSeats: 4,
    });

    expect(slot.availableSeats).toBe(10);
    slot.isBlocked = true;
    expect(slot.availableSeats).toBe(0);
  });

  it('defaults PlatformSetting to INR, instantBook false, SMS disabled', () => {
    const settings = new models.PlatformSetting();
    expect(settings.defaultCurrency).toBe('INR');
    expect(settings.instantBookDefault).toBe(false);
    expect(settings.smsNotificationsEnabled).toBe(false);
  });
});
