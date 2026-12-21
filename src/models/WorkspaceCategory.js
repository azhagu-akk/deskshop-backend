import mongoose from 'mongoose';

const { Schema } = mongoose;

const workspaceCategorySchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required.'],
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
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    icon: {
      type: String,
      trim: true,
      default: 'Building2',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

export const WorkspaceCategory = mongoose.model('WorkspaceCategory', workspaceCategorySchema);
