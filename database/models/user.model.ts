import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IUser extends Document {
  clerkId: string;
  username: string;
  name: string;
  bio: string;
  image: string;
  isPrivate: boolean;
  lastCheckedActivityAt: Date | null;
  readActivityIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    clerkId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
    },
    bio: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    image: {
      type: String,
      required: true,
      trim: true,
    },
    isPrivate: {
      type: Boolean,
      default: false,
    },
    lastCheckedActivityAt: {
      type: Date,
      default: null,
    },
    readActivityIds: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

// Reuse the existing model during Next.js development hot reloads.
const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) ||
  mongoose.model<IUser>("User", UserSchema);

export default User;
