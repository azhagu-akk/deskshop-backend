import mongoose from 'mongoose';

const { Schema } = mongoose;

export const NOTIFICATION_TYPES = [
  'registration_confirmation',
  'email_verification',
  'owner_verification',
  'workspace_verification',
  'booking_request',
  'booking_approved',
  'booking_rejected',
  'booking_cancelled',
  'booking_completed',
  'inquiry_received',
  'inquiry_response',
  'meeting_request',
  'meeting_confirmation',
  'meeting_rejected',
  'review_received',
  'system',
];

const notificationSchema = new Schema(
  {
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    entityType: {
      type: String,
      enum: ['booking', 'workspace', 'inquiry', 'meeting', 'review', 'owner_profile', 'user', 'system'],
      default: 'system',
    },
    entityId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    dedupeKey: {
      type: String,
      unique: true,
      sparse: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    channels: {
      inApp: { type: Boolean, default: true },
      email: { type: String, enum: ['sent', 'skipped', 'failed'], default: 'skipped' },
      sms: { type: String, enum: ['sent', 'skipped', 'failed'], default: 'skipped' },
    },
  },
  { timestamps: true }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
