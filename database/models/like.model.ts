import mongoose, { Schema, Types, type Document, type Model } from "mongoose";

export interface ILike extends Document {
  userId: Types.ObjectId;
  threadId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const LikeSchema = new Schema<ILike>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    threadId: {
      type: Schema.Types.ObjectId,
      ref: "Thread",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent a user from liking the same thread more than once.
LikeSchema.index({ userId: 1, threadId: 1 }, { unique: true });

// Optimize retrieving likes for a thread.
LikeSchema.index({ threadId: 1 });

// Reuse the existing model during Next.js development hot reloads.
const Like: Model<ILike> =
  (mongoose.models.Like as Model<ILike>) ||
  mongoose.model<ILike>("Like", LikeSchema);

export default Like;
