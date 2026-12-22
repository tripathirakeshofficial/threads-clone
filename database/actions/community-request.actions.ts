import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import CommunityMember, {
  type CommunityMemberRole,
  type CommunityMemberStatus,
} from "@/database/models/community-member.model";
import Community from "@/database/models/community.model";

export interface PopulatedCommunityApplicant {
  _id: Types.ObjectId;
  name: string;
  username: string;
  image: string;
}

export interface PopulatedPendingCommunityRequest {
  _id: Types.ObjectId;
  communityId: Types.ObjectId;
  userId: PopulatedCommunityApplicant | null;
  role: CommunityMemberRole;
  status: CommunityMemberStatus;
  requestedAt: Date | null;
  joinedAt: Date | null;
  reviewedAt: Date | null;
  reviewedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

// Retrieve pending membership requests with applicant profile details.
export const getPendingCommunityRequests = async (
  communityId: Types.ObjectId,
  page = 1,
  limit = 20,
) => {
  await connectToDatabase();

  const normalizedPage = Number.isFinite(page)
    ? Math.max(1, Math.floor(page))
    : 1;

  const normalizedLimit = Number.isFinite(limit)
    ? Math.min(50, Math.max(1, Math.floor(limit)))
    : 20;

  const filter = {
    communityId,
    status: "pending" as const,
  };

  const [requests, total] = await Promise.all([
    CommunityMember.find(filter)
      .populate("userId", "name username image")
      .sort({ requestedAt: 1, _id: 1 })
      .skip((normalizedPage - 1) * normalizedLimit)
      .limit(normalizedLimit)
      .lean<PopulatedPendingCommunityRequest[]>(),
    CommunityMember.countDocuments(filter),
  ]);

  return {
    requests,
    total,
    page: normalizedPage,
    limit: normalizedLimit,
    totalPages: Math.ceil(total / normalizedLimit),
  };
};

// Approve a pending membership request and assign the selected role.
export const approveCommunityRequest = async (
  communityId: Types.ObjectId,
  userId: Types.ObjectId,
  reviewerId: Types.ObjectId,
  role: CommunityMemberRole = "member",
) => {
  await connectToDatabase();

  const community = await Community.findOne({
    _id: communityId,
    status: "active",
  })
    .select("_id")
    .lean();

  if (!community) {
    return { status: "not-found" as const };
  }

  const reviewedAt = new Date();

  const result = await CommunityMember.updateOne(
    {
      communityId,
      userId,
      status: "pending",
    },
    {
      $set: {
        role,
        status: "active",
        joinedAt: reviewedAt,
        reviewedAt,
        reviewedBy: reviewerId,
      },
    },
  );

  if (result.modifiedCount === 0) {
    return { status: "not-pending" as const };
  }

  return { status: "approved" as const };
};

// Reject a pending membership request.
export const rejectCommunityRequest = async (
  communityId: Types.ObjectId,
  userId: Types.ObjectId,
) => {
  await connectToDatabase();

  const community = await Community.findOne({
    _id: communityId,
    status: "active",
  })
    .select("_id")
    .lean();

  if (!community) {
    return { status: "not-found" as const };
  }

  const result = await CommunityMember.deleteOne({
    communityId,
    userId,
    status: "pending",
  });

  if (result.deletedCount === 0) {
    return { status: "not-pending" as const };
  }

  return { status: "rejected" as const };
};
