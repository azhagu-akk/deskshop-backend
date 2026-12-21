import mongoose from 'mongoose';
import {
  CURRENCIES,
  VERIFICATION_STATUS,
} from '../constants/index.js';

const { Schema } = mongoose;

const workspaceImageSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    caption: { type: String, trim: true, maxlength: 150, default: '' },
    isPrimary: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { _id: true }
);

const operatingHourSchema = new Schema(
  {
    dayOfWeek: { type: Number, min: 0, max: 6, required: true },
    openTime: { type: String, default: '09:00', match: /^\d{2}:\d{2}$/ },
    closeTime: { type: String, default: '21:00', match: /^\d{2}:\d{2}$/ },
    isClosed: { type: Boolean, default: false },
  },
  { _id: false }
);

const defaultOperatingHours = () =>
  [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    openTime: '09:00',
    closeTime: '21:00',
    isClosed: dayOfWeek === 0,
  }));

const workspaceSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    ownerProfileId: {
      type: Schema.Types.ObjectId,
      ref: 'SpaceOwnerProfile',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Workspace name is required.'],
      trim: true,
      minlength: 3,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required.'],
      trim: true,
      minlength: 20,
      maxlength: 3000,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'WorkspaceCategory',
      default: null,
      index: true,
    },
    workspaceType: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 60,
      required: true,
      index: true,
    },
    environmentTags: {
      type: [String],
      default: [],
    },
    address: {
      street: { type: String, required: true, trim: true },
      landmark: { type: String, trim: true, default: '' },
      city: { type: String, required: true, trim: true, index: true },
      state: { type: String, required: true, trim: true },
      country: { type: String, required: true, trim: true, default: 'India' },
      postalCode: { type: String, trim: true, default: '' },
    },
    location: {
      address: {
        type: String,
        required: true
      },
      locality: {
        type: String,
        required: true
      },
      city: {
        type: String,
        required: true
      },
      state: {
        type: String,
        required: true
      },
      country: {
        type: String,
        required: true
      },
      postalCode: {
        type: String
      },
      coordinates: {
        type: {
          type: String,
          enum: ["Point"],
          required: true,
          default: "Point"
        },
        coordinates: {
          type: [Number],
          required: true,
          validate: {
            validator: (value) =>
              value.length === 2 &&
              value[0] >= -180 &&
              value[0] <= 180 &&
              value[1] >= -90 &&
              value[1] <= 90,
            message: "Coordinates must be [longitude, latitude]."
          }
        }
      }
    },
    totalAreaSqFt: {
      type: Number,
      required: true,
      min: [20, 'Area must be at least 20 sq. ft.'],
    },
    seatingCapacity: {
      type: Number,
      required: true,
      min: [1, 'Seating capacity must be at least 1.'],
    },
    pricing: {
      currency: {
        type: String,
        enum: Object.values(CURRENCIES),
        default: CURRENCIES.INR,
      },
      hourlyRate: { type: Number, min: 0, default: null },
      dailyRate: { type: Number, min: 0, default: null },
      monthlyRate: { type: Number, min: 0, default: null },
      securityDeposit: { type: Number, min: 0, default: 0 },
      taxPercent: { type: Number, min: 0, max: 50, default: 18 },
    },
    amenities: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Amenity',
      },
    ],
    images: {
      type: [workspaceImageSchema],
      default: [],
    },
    operatingHours: {
      type: [operatingHourSchema],
      default: defaultOperatingHours,
    },
    slotDurationMinutes: {
      type: Number,
      enum: [30, 60],
      default: 60,
    },
    bookingPolicy: {
      instantBook: { type: Boolean, default: false },
      cancellationWindowHours: { type: Number, min: 0, default: 24 },
      minBookingHours: { type: Number, min: 1, default: 1 },
      maxBookingDays: { type: Number, min: 1, default: 30 },
    },
    availabilityStatus: {
      type: String,
      enum: ['available', 'limited', 'full', 'temporarily_closed'],
      default: 'available',
    },
    verificationStatus: {
      type: String,
      enum: Object.values(VERIFICATION_STATUS),
      default: VERIFICATION_STATUS.PENDING,
      index: true,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    isPublished: {
      type: Boolean,
      default: false,
      index: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    ratingSummary: {
      average: { type: Number, default: 0, min: 0, max: 5 },
      count: { type: Number, default: 0, min: 0 },
      breakdown: {
        1: { type: Number, default: 0 },
        2: { type: Number, default: 0 },
        3: { type: Number, default: 0 },
        4: { type: Number, default: 0 },
        5: { type: Number, default: 0 },
      },
    },
    popularityScore: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

workspaceSchema.index({ 'location.coordinates': '2dsphere' });
workspaceSchema.index({
  name: 'text',
  description: 'text',
  'address.city': 'text',
  'address.street': 'text',
});
workspaceSchema.index({
  verificationStatus: 1,
  isPublished: 1,
  isDeleted: 1,
  'address.city': 1,
  workspaceType: 1,
});
workspaceSchema.index({
  'pricing.hourlyRate': 1,
  seatingCapacity: 1,
  totalAreaSqFt: 1,
  'ratingSummary.average': -1,
});
workspaceSchema.index({ amenities: 1 });
workspaceSchema.index({ ownerId: 1, isDeleted: 1, createdAt: -1 });

export const Workspace = mongoose.model('Workspace', workspaceSchema);
