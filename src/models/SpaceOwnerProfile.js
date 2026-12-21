import mongoose from 'mongoose';
import { VERIFICATION_STATUS } from '../constants/index.js';

const { Schema } = mongoose;

const ownerDocumentSchema = new Schema(
  {
    docType: {
      type: String,
      enum: ['business_registration', 'identity_proof', 'address_proof', 'other'],
      required: true,
    },
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    fileName: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const spaceOwnerProfileSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    businessName: {
      type: String,
      required: [true, 'Business name is required.'],
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    businessEmail: {
      type: String,
      required: [true, 'Business email is required.'],
      lowercase: true,
      trim: true,
    },
    businessPhone: {
      type: String,
      required: [true, 'Business phone is required.'],
      trim: true,
    },
    taxId: {
      type: String,
      trim: true,
      default: '',
    },
    businessAddress: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      country: { type: String, trim: true, default: 'India' },
      postalCode: { type: String, trim: true, default: '' },
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: '',
    },
    documents: {
      type: [ownerDocumentSchema],
      default: [],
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
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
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

spaceOwnerProfileSchema.index({ verificationStatus: 1, createdAt: -1 });

export const SpaceOwnerProfile = mongoose.model('SpaceOwnerProfile', spaceOwnerProfileSchema);
