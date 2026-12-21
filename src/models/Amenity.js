import mongoose from 'mongoose';

const { Schema } = mongoose;

const amenitySchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Amenity name is required.'],
      unique: true,
      trim: true,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    icon: {
      type: String,
      trim: true,
      default: 'CheckCircle2',
    },
    category: {
      type: String,
      enum: ['connectivity', 'comfort', 'facility', 'security', 'access', 'food_beverage'],
      default: 'facility',
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 250,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

export const Amenity = mongoose.model('Amenity', amenitySchema);
