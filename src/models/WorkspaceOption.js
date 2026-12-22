import mongoose from 'mongoose';

const { Schema } = mongoose;

export const OPTION_KINDS = Object.freeze({
  WORKSPACE_TYPE: 'workspace_type',
  ENVIRONMENT_TAG: 'environment_tag',
  DOCUMENT_TYPE: 'document_type',
});

const workspaceOptionSchema = new Schema(
  {
    kind: {
      type: String,
      enum: Object.values(OPTION_KINDS),
      required: true,
      index: true,
    },
    value: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 60,
    },
    label: {
      type: String,
      required: [true, 'Label is required.'],
      trim: true,
      maxlength: 80,
    },
    scope: {
      type: String,
      enum: ['global', 'owner'],
      default: 'global',
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

workspaceOptionSchema.index({ kind: 1, value: 1, ownerId: 1 }, { unique: true });

export const WorkspaceOption = mongoose.model('WorkspaceOption', workspaceOptionSchema);
