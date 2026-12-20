import {
  Schema,
  model,
  models,
  Types,
  type Document,
  type Model,
} from "mongoose";

export type CommunityVisibility = "public" | "private";
export type CommunityStatus = "active" | "deleting";

export interface ICommunity extends Document {
  publicId: string;
  name: string;
  description: string;
  image: string;
  rules: string[];
  visibility: CommunityVisibility;
  ownerId: Types.ObjectId;
  status: CommunityStatus;
  createdAt: Date;
  updatedAt: Date;
}

const CommunitySchema = new Schema<ICommunity>(
  {
    publicId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 50,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    image: {
      type: String,
      default: "",
      trim: true,
    },
    rules: {
      type: [String],
      default: [],
    },
    visibility: {
      type: String,
      enum: ["public", "private"],
      default: "public",
      required: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "deleting"],
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

CommunitySchema.index({ ownerId: 1 });
CommunitySchema.index({ visibility: 1, createdAt: -1 });
CommunitySchema.index({ status: 1, createdAt: -1, _id: -1 });

const Community: Model<ICommunity> =
  (models.Community as Model<ICommunity>) ||
  model<ICommunity>("Community", CommunitySchema);

export default Community;
