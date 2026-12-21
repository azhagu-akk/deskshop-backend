import mongoose from 'mongoose';
import { MEETING_STATUS } from '../constants/index.js';

const { Schema } = mongoose;

const meetingRequestSchema = new Schema(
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
    meetingDate: {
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
    meetingMode: {
      type: String,
      enum: ['in_person', 'virtual'],
      default: 'in_person',
    },
    meetingLink: {
      type: String,
      trim: true,
      default: '',
    },
    expectations: {
      quietEnvironment: { type: Boolean, default: false },
      collaborativeEnvironment: { type: Boolean, default: false },
      networkingOpportunities: { type: Boolean, default: false },
      privateWorkingArea: { type: Boolean, default: false },
      teamCollaborationFacilities: { type: Boolean, default: false },
      meetingRoomRequirements: { type: String, trim: true, maxlength: 500, default: '' },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    status: {
      type: String,
      enum: Object.values(MEETING_STATUS),
      default: MEETING_STATUS.PENDING,
      index: true,
    },
    responseNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  { timestamps: true }
);

meetingRequestSchema.index({ ownerId: 1, status: 1, meetingDate: 1 });
meetingRequestSchema.index({ userId: 1, createdAt: -1 });

export const MeetingRequest = mongoose.model('MeetingRequest', meetingRequestSchema);
