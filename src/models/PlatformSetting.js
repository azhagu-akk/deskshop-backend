import mongoose from 'mongoose';
import { CURRENCIES } from '../constants/index.js';

const { Schema } = mongoose;

const platformSettingSchema = new Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
      immutable: true,
    },
    platformName: {
      type: String,
      default: 'DeskShop',
      trim: true,
    },
    commissionPercent: {
      type: Number,
      default: 10,
      min: 0,
      max: 50,
    },
    defaultCurrency: {
      type: String,
      enum: Object.values(CURRENCIES),
      default: CURRENCIES.INR,
    },
    defaultCancellationWindowHours: {
      type: Number,
      default: 24,
      min: 0,
    },
    maxPendingHoldMinutes: {
      type: Number,
      default: 60,
      min: 15,
    },
    instantBookDefault: {
      type: Boolean,
      default: false,
    },
    smsNotificationsEnabled: {
      type: Boolean,
      default: false,
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    supportEmail: {
      type: String,
      default: 'support@smartcoworking.local',
      lowercase: true,
      trim: true,
    },
    maxUploadSizeMB: {
      type: Number,
      default: 5,
      min: 1,
      max: 20,
    },
  },
  { timestamps: true }
);

export const PlatformSetting = mongoose.model('PlatformSetting', platformSettingSchema);
