import {
  type Document,
  type Model,
  model,
  models,
  Schema,
  type Types,
} from "mongoose";

export type ConversationType = "direct" | "group";
export type ConversationStatus = "active" | "pending" | "declined";

export interface IConversation extends Document {
  _id: Types.ObjectId;
  type: ConversationType;
  isGroup: boolean;
  title?: string | null;
  participants: Types.ObjectId[];
  adminIds: Types.ObjectId[];
  pendingParticipants: Types.ObjectId[];
  directKey?: string | null;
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
      enum: ["direct", "group"],
      default: "direct",
      required: true,
    },
    isGroup: {
      type: Boolean,
      default: false,
      index: true,
    },
    title: {
      type: String,
      default: null,
      trim: true,
      maxlength: 100,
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
    },
    adminIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
    },
    pendingParticipants: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
    },
    directKey: {
      type: String,
      default: null,
      sparse: true,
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

ConversationSchema.pre("validate", function () {
  const count = Array.isArray(this.participants) ? this.participants.length : 0;
  if (this.isGroup || this.type === "group") {
    if (count < 1) {
      this.invalidate(
        "participants",
        "Group conversations must have at least 1 participant.",
      );
    }
  } else if (count !== 2) {
    this.invalidate(
      "participants",
      "Direct conversations must have exactly 2 participants.",
    );
  }
});

// Fast inbox and requests list queries sorted by most recent activity
ConversationSchema.index({
  participants: 1,
  status: 1,
  lastMessageAt: -1,
  _id: -1,
});

ConversationSchema.index({
  pendingParticipants: 1,
  updatedAt: -1,
});

if (process.env.NODE_ENV !== "production" && models.Conversation) {
  delete models.Conversation;
}

const Conversation: Model<IConversation> =
  models.Conversation ||
  model<IConversation>("Conversation", ConversationSchema);

export default Conversation;
