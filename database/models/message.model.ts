import {
  type Document,
  type Model,
  model,
  models,
  Schema,
  type Types,
} from "mongoose";

export interface IMessageMedia {
  url: string;
  key: string;
}

export interface IMessage extends Document {
  _id: Types.ObjectId;
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  text: string;
  media: IMessageMedia[];
  sharedThreadId?: Types.ObjectId | null;
  deliveredTo: Types.ObjectId[];
  readBy: Types.ObjectId[];
  deletedFor: Types.ObjectId[];
  editedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const MessageMediaSchema = new Schema<IMessageMedia>(
  {
    url: { type: String, required: true, trim: true },
    key: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const MessageSchema = new Schema<IMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    text: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000,
    },
    media: {
      type: [MessageMediaSchema],
      default: [],
    },
    sharedThreadId: {
      type: Schema.Types.ObjectId,
      ref: "Thread",
      default: null,
    },
    deliveredTo: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
    },
    readBy: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
    },
    deletedFor: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
    },
    editedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Cursor pagination within a conversation (newest-first fetch, reversed in UI)
MessageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });

const Message: Model<IMessage> =
  models.Message || model<IMessage>("Message", MessageSchema);

export default Message;
