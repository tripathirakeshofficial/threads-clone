import mongoose, { Schema, Types, type Document, type Model } from "mongoose";

export interface IRepost extends Document {
  userId: Types.ObjectId;
  threadId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const RepostSchema = new Schema<IRepost>(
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

// Prevent a user from reposting the same thread more than once.
RepostSchema.index({ userId: 1, threadId: 1 }, { unique: true });

// Optimize paginated profile Reposts tab and home feed queries.
RepostSchema.index({ userId: 1, createdAt: -1 });

// Optimize repost counts, activity lookups, and deletion cleanup.
RepostSchema.index({ threadId: 1, createdAt: -1 });

// Reuse the existing model during Next.js development hot reloads.
const Repost: Model<IRepost> =
  (mongoose.models.Repost as Model<IRepost>) ||
  mongoose.model<IRepost>("Repost", RepostSchema);

export default Repost;
