import mongoose, { Schema, Types, type Document, type Model } from "mongoose";

export interface IThread extends Document {
  publicId: string;
  text: string;
  author: Types.ObjectId;
  parentId: Types.ObjectId | null;
  communityId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ThreadSchema = new Schema<IThread>(
  {
    publicId: {
      type: String,
      required: true,
      immutable: true,
      trim: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: "Thread",
      default: null,
    },
    communityId: {
      type: Schema.Types.ObjectId,
      ref: "Community",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Enforce unique public identifiers for threads and replies.
ThreadSchema.index({ publicId: 1 }, { unique: true });

// Optimize user profile feeds and chronological reply lookups.
ThreadSchema.index({ author: 1, createdAt: -1 });
ThreadSchema.index({ parentId: 1, createdAt: 1 });

// Optimize Community feeds and Community-specific reply lookups.
ThreadSchema.index({ communityId: 1, parentId: 1, createdAt: 1 });

// Reuse the existing model during Next.js development hot reloads.
const Thread: Model<IThread> =
  (mongoose.models.Thread as Model<IThread>) ||
  mongoose.model<IThread>("Thread", ThreadSchema);

export default Thread;
