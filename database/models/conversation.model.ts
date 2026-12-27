import {
  type Document,
  type Model,
  model,
  models,
  Schema,
  type Types,
} from "mongoose";

export type ConversationType = "direct";
export type ConversationStatus = "active" | "pending" | "declined";

export interface IConversation extends Document {
  _id: Types.ObjectId;
  type: ConversationType;
  participants: Types.ObjectId[];
  directKey: string;
  status: ConversationStatus;
  initiatedBy: Types.ObjectId;
  acceptedAt?: Date | null;
  lastMessageAt?: Date | null;
  lastMessagePreview: string;
  lastMessageSenderId?: Types.ObjectId | null;
  unreadCounts: Map<string, number>;
  lastReadAt: Map<string, Date>;
  deletedFor: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IConversation>(
  {
    type: {
      type: String,
      enum: ["direct"],
      default: "direct",
      required: true,
    },
    participants: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
      ],
      required: true,
      validate: {
        validator: (value: Types.ObjectId[]) => value.length === 2,
        message: "Direct conversations must have exactly 2 participants.",
      },
    },
    directKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "pending", "declined"],
      default: "active",
      required: true,
      index: true,
    },
    initiatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    lastMessageAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastMessagePreview: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200,
    },
    lastMessageSenderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    unreadCounts: {
      type: Map,
      of: Number,
      default: () => new Map<string, number>(),
    },
    lastReadAt: {
      type: Map,
      of: Date,
      default: () => new Map<string, Date>(),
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
  },
  {
    timestamps: true,
  },
);

// Fast inbox and requests list queries sorted by most recent activity
ConversationSchema.index({
  participants: 1,
  status: 1,
  lastMessageAt: -1,
  _id: -1,
});

const Conversation: Model<IConversation> =
  models.Conversation ||
  model<IConversation>("Conversation", ConversationSchema);

export default Conversation;
