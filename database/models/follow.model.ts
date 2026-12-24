import mongoose, { Schema, type Document, type Model } from "mongoose";

export type FollowStatus = "active" | "pending";

export interface IFollow extends Document {
  follower: mongoose.Types.ObjectId;
  following: mongoose.Types.ObjectId;
  status: FollowStatus;
  createdAt: Date;
  updatedAt: Date;
}

const FollowSchema = new Schema<IFollow>(
  {
    follower: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    following: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "pending"],
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent duplicate follow edges between the same two users.
FollowSchema.index({ follower: 1, following: 1 }, { unique: true });

// Speed up follower lists, following lists, and pending request queries.
FollowSchema.index({ following: 1, status: 1, createdAt: -1 });
FollowSchema.index({ follower: 1, status: 1, createdAt: -1 });

// Reuse the existing model during Next.js development hot reloads.
const Follow: Model<IFollow> =
  (mongoose.models.Follow as Model<IFollow>) ||
  mongoose.model<IFollow>("Follow", FollowSchema);

export default Follow;
