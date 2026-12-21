import mongoose from 'mongoose';
import { INQUIRY_STATUS, ROLES } from '../constants/index.js';

const { Schema } = mongoose;

const inquiryReplySchema = new Schema(
  {
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    senderRole: {
      type: String,
      enum: Object.values(ROLES),
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const inquirySchema = new Schema(
  {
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
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    requestedDate: {
      type: String,
      default: '',
    },
    teamSize: {
      type: Number,
      min: 1,
      default: null,
    },
    budget: {
      type: Number,
      min: 0,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(INQUIRY_STATUS),
      default: INQUIRY_STATUS.OPEN,
      index: true,
    },
    replies: {
      type: [inquiryReplySchema],
      default: [],
    },
    convertedBookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
  },
  { timestamps: true }
);

inquirySchema.index({ ownerId: 1, status: 1, updatedAt: -1 });
inquirySchema.index({ userId: 1, createdAt: -1 });

export const Inquiry = mongoose.model('Inquiry', inquirySchema);
