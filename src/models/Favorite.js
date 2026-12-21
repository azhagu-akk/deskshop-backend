import mongoose from 'mongoose';

const { Schema } = mongoose;

const favoriteSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
  },
  { timestamps: true }
);

favoriteSchema.index({ userId: 1, workspaceId: 1 }, { unique: true });
favoriteSchema.index({ workspaceId: 1 });

export const Favorite = mongoose.model('Favorite', favoriteSchema);
