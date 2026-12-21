import {
  model,
  models,
  Schema,
  Types,
  type Document,
  type Model,
} from "mongoose";

export type CommunityMemberRole = "admin" | "moderator" | "member";
export type CommunityMemberStatus = "pending" | "active" | "banned";

export interface ICommunityMember extends Document {
  communityId: Types.ObjectId;
  userId: Types.ObjectId;
  role: CommunityMemberRole;
  status: CommunityMemberStatus;
  requestedAt: Date | null;
  joinedAt: Date | null;
  reviewedAt: Date | null;
  reviewedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityMemberSchema = new Schema<ICommunityMember>(
  {
    communityId: {
      type: Schema.Types.ObjectId,
      ref: "Community",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "moderator", "member"],
      default: "member",
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "active", "banned"],
      default: "pending",
      required: true,
    },
    requestedAt: {
      type: Date,
      default: null,
    },
    joinedAt: {
      type: Date,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

CommunityMemberSchema.index({ communityId: 1, userId: 1 }, { unique: true });

CommunityMemberSchema.index({ userId: 1, status: 1, joinedAt: -1 });

CommunityMemberSchema.index({ communityId: 1, status: 1, joinedAt: -1 });

const CommunityMember: Model<ICommunityMember> =
  (models.CommunityMember as Model<ICommunityMember>) ||
  model<ICommunityMember>("CommunityMember", CommunityMemberSchema);

export default CommunityMember;
