import { Document, Model, Schema, Types, model, models } from "mongoose";

export interface IBookmark extends Document {
  userId: Types.ObjectId;
  threadId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const bookmarkSchema = new Schema<IBookmark>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    threadId: {
      type: Schema.Types.ObjectId,
      ref: "Thread",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent duplicate bookmarks for the same user/thread pair and speed up saved-feed pagination.
bookmarkSchema.index({ userId: 1, threadId: 1 }, { unique: true });
bookmarkSchema.index({ userId: 1, createdAt: -1, _id: -1 });

const Bookmark: Model<IBookmark> =
  models.Bookmark || model<IBookmark>("Bookmark", bookmarkSchema);

export default Bookmark;
