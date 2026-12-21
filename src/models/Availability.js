import mongoose from 'mongoose';

const { Schema } = mongoose;

const availabilitySchema = new Schema(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    slotStart: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    slotEnd: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    slotStartAt: {
      type: Date,
      required: true,
    },
    slotEndAt: {
      type: Date,
      required: true,
    },
    totalSeats: {
      type: Number,
      required: true,
      min: 1,
    },
    reservedSeats: {
      type: Number,
      default: 0,
      min: 0,
    },
    blockedSeats: {
      type: Number,
      default: 0,
      min: 0,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    blockReason: {
      type: String,
      default: '',
    },
    version: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

availabilitySchema.virtual('availableSeats').get(function getAvailableSeats() {
  if (this.isBlocked) return 0;
  return Math.max(0, this.totalSeats - this.reservedSeats - this.blockedSeats);
});

availabilitySchema.index({ workspaceId: 1, date: 1, slotStart: 1 }, { unique: true });
availabilitySchema.index({ workspaceId: 1, slotStartAt: 1, slotEndAt: 1 });

export const Availability = mongoose.model('Availability', availabilitySchema);
