import mongoose, { Schema, type Document, type Model } from "mongoose";

import {
  ALLOW_MENTIONS_OPTIONS,
  type AllowMentionsOption,
  DEFAULT_FEED_OPTIONS,
  type DefaultFeedOption,
  REPLY_AUDIENCE_OPTIONS,
  type ReplyAudienceOption,
} from "@/lib/validations/settings";

export {
  ALLOW_MENTIONS_OPTIONS,
  type AllowMentionsOption,
  DEFAULT_FEED_OPTIONS,
  type DefaultFeedOption,
  REPLY_AUDIENCE_OPTIONS,
  type ReplyAudienceOption,
};

export interface INotificationPreferences {
  pauseAll: boolean;
  follows: boolean;
  followRequests: boolean;
  likes: boolean;
  replies: boolean;
  mentions: boolean;
  communities: boolean;
  messages: boolean;
}

export interface IContentPreferences {
  defaultFeed: DefaultFeedOption;
  hideSensitiveMedia: boolean;
  hiddenWords: string[];
}

export interface IUser extends Document {
  clerkId: string;
  username: string;
  name: string;
  bio: string;
  image: string;
  isPrivate: boolean;
  allowMentions: AllowMentionsOption;
  defaultReplyAudience: ReplyAudienceOption;
  hideCounts: boolean;
  notificationPreferences: INotificationPreferences;
  contentPreferences: IContentPreferences;
  lastCheckedActivityAt: Date | null;
  readActivityIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

const NotificationPreferencesSchema = new Schema<INotificationPreferences>(
  {
    pauseAll: { type: Boolean, default: false },
    follows: { type: Boolean, default: true },
    followRequests: { type: Boolean, default: true },
    likes: { type: Boolean, default: true },
    replies: { type: Boolean, default: true },
    mentions: { type: Boolean, default: true },
    communities: { type: Boolean, default: true },
    messages: { type: Boolean, default: true },
  },
  { _id: false },
);

const ContentPreferencesSchema = new Schema<IContentPreferences>(
  {
    defaultFeed: {
      type: String,
      enum: DEFAULT_FEED_OPTIONS,
      default: "for_you",
    },
    hideSensitiveMedia: {
      type: Boolean,
      default: false,
    },
    hiddenWords: {
      type: [String],
      default: [],
    },
  },
  { _id: false },
);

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
    allowMentions: {
      type: String,
      enum: ALLOW_MENTIONS_OPTIONS,
      default: "everyone",
    },
    defaultReplyAudience: {
      type: String,
      enum: REPLY_AUDIENCE_OPTIONS,
      default: "everyone",
    },
    hideCounts: {
      type: Boolean,
      default: false,
    },
    notificationPreferences: {
      type: NotificationPreferencesSchema,
      default: () => ({
        pauseAll: false,
        follows: true,
        followRequests: true,
        likes: true,
        replies: true,
        mentions: true,
        communities: true,
        messages: true,
      }),
    },
    contentPreferences: {
      type: ContentPreferencesSchema,
      default: () => ({
        defaultFeed: "for_you",
        hideSensitiveMedia: false,
        hiddenWords: [],
      }),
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
