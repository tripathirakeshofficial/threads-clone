import mongoose, { Schema, Types, type Document, type Model } from "mongoose";

import {
  REPLY_AUDIENCE_OPTIONS,
  type ReplyAudienceOption,
} from "@/database/models/user.model";
import {
  MAX_THREAD_HASHTAGS,
  MAX_THREAD_MENTIONS,
} from "@/lib/utils/thread-text.utils";
import { MAX_THREAD_IMAGES } from "@/lib/validations/thread";

export interface IThreadMedia {
  url: string;
  key: string;
}

export interface IThread extends Document {
  publicId: string;
  text: string;
  author: Types.ObjectId;
  parentId: Types.ObjectId | null;
  quotedThreadId: Types.ObjectId | null;
  communityId: Types.ObjectId | null;
  replyAudience: ReplyAudienceOption;
  media: IThreadMedia[];
  mentions: string[];
  hashtags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const ThreadMediaSchema = new Schema<IThreadMedia>(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false },
);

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
      default: "",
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
    quotedThreadId: {
      type: Schema.Types.ObjectId,
      ref: "Thread",
      default: null,
    },
    communityId: {
      type: Schema.Types.ObjectId,
      ref: "Community",
      default: null,
    },
    replyAudience: {
      type: String,
      enum: REPLY_AUDIENCE_OPTIONS,
      default: "everyone",
    },
    media: {
      type: [ThreadMediaSchema],
      default: [],
      validate: {
        validator: (items: IThreadMedia[]) => items.length <= MAX_THREAD_IMAGES,
        message: `A thread can contain at most ${MAX_THREAD_IMAGES} images.`,
      },
    },
    mentions: {
      type: [String],
      default: [],
      validate: {
        validator: (items: string[]) => items.length <= MAX_THREAD_MENTIONS,
        message: `A thread can contain at most ${MAX_THREAD_MENTIONS} mentions.`,
      },
    },
    hashtags: {
      type: [String],
      default: [],
      validate: {
        validator: (items: string[]) => items.length <= MAX_THREAD_HASHTAGS,
        message: `A thread can contain at most ${MAX_THREAD_HASHTAGS} hashtags.`,
      },
    },
  },
  {
    timestamps: true,
  },
);

// Require either non-empty text or at least one image.
ThreadSchema.pre("validate", function () {
  const hasText = Boolean(this.text && this.text.trim().length > 0);
  const hasMedia = Array.isArray(this.media) && this.media.length > 0;

  if (!hasText && !hasMedia) {
    this.invalidate("text", "Thread must include text or at least one image.");
  }
});

// Enforce unique public identifiers for threads and replies.
ThreadSchema.index({ publicId: 1 }, { unique: true });

// Optimize user profile feeds and chronological reply lookups.
ThreadSchema.index({ author: 1, createdAt: -1 });
ThreadSchema.index({ parentId: 1, createdAt: 1 });

// Optimize quote-count lookups and chronological quote queries.
ThreadSchema.index({ quotedThreadId: 1, createdAt: -1 });

// Optimize Community feeds and Community-specific reply lookups.
ThreadSchema.index({ communityId: 1, parentId: 1, createdAt: 1 });

// Optimize mention lookups and hashtag search / trending queries.
ThreadSchema.index({ mentions: 1, createdAt: -1 });
ThreadSchema.index({ hashtags: 1, communityId: 1, createdAt: -1 });

// Reuse the existing model during Next.js development hot reloads.
const Thread: Model<IThread> =
  (mongoose.models.Thread as Model<IThread>) ||
  mongoose.model<IThread>("Thread", ThreadSchema);

export default Thread;
