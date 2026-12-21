import mongoose from 'mongoose';
import { BOOKING_STATUS, CURRENCIES } from '../constants/index.js';

const { Schema } = mongoose;

const statusHistorySchema = new Schema(
  {
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      required: true,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reason: {
      type: String,
      default: '',
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const bookingSchema = new Schema(
  {
    bookingReference: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceInquiryId: {
      type: Schema.Types.ObjectId,
      ref: 'Inquiry',
      default: null,
    },
    bookingDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    startTime: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    durationHours: {
      type: Number,
      required: true,
      min: 0.5,
    },
    numberOfPersons: {
      type: Number,
      required: true,
      min: 1,
    },
    pricingSnapshot: {
      unitType: { type: String, enum: ['hourly', 'daily'], default: 'hourly' },
      unitRate: { type: Number, required: true, min: 0 },
      subtotal: { type: Number, required: true, min: 0 },
      taxPercent: { type: Number, default: 18, min: 0 },
      taxAmount: { type: Number, default: 0, min: 0 },
      totalAmount: { type: Number, required: true, min: 0 },
      currency: {
        type: String,
        enum: Object.values(CURRENCIES),
        default: CURRENCIES.INR,
      },
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.PENDING,
      index: true,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    hasReview: {
      type: Boolean,
      default: false,
    },
    seatHoldReleased: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

bookingSchema.index({ workspaceId: 1, bookingDate: 1, status: 1, startAt: 1, endAt: 1 });
bookingSchema.index({ userId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ status: 1, endAt: 1 });

export const Booking = mongoose.model('Booking', bookingSchema);
