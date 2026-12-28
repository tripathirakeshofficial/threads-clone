import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import CommunityMember, {
  type CommunityMemberStatus,
} from "@/database/models/community-member.model";
import Community, {
  type CommunityVisibility,
} from "@/database/models/community.model";

// Join a public Community or request access to a private Community.
export const joinCommunity = async (
  communityId: Types.ObjectId,
  userId: Types.ObjectId,
) => {
  await connectToDatabase();

  const community = await Community.findOne({
    _id: communityId,
    status: "active",
  })
    .select("_id ownerId visibility")
    .lean<{
      _id: Types.ObjectId;
      ownerId: Types.ObjectId;
      visibility: CommunityVisibility;
    } | null>();

  if (!community) {
    return { status: "not-found" as const };
  }

  if (new Types.ObjectId(String(community.ownerId)).equals(userId)) {
    return { status: "owner" as const };
  }

  const existingMembership = await CommunityMember.findOne({
    communityId,
    userId,
  })
    .select("status")
    .lean<{ status: CommunityMemberStatus } | null>();

  if (existingMembership) {
    return {
      status: existingMembership.status,
    };
  }

  const membershipStatus =
    community.visibility === "private" ? "pending" : "active";

  try {
    await CommunityMember.create({
      communityId,
      userId,
      role: "member",
      status: membershipStatus,
      requestedAt: new Date(),
      ...(membershipStatus === "active" && {
        joinedAt: new Date(),
      }),
    });

    return {
      status: membershipStatus,
    };
  } catch (error) {
    // A concurrent request may have created the unique membership record.
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      const membership = await CommunityMember.findOne({
        communityId,
        userId,
      })
        .select("status")
        .lean<{ status: CommunityMemberStatus } | null>();

      if (membership) {
        return { status: membership.status };
      }
    }

    throw error;
  }
};

// Leave a Community by removing the user's active membership.
export const leaveCommunity = async (
  communityId: Types.ObjectId,
  userId: Types.ObjectId,
) => {
  await connectToDatabase();

  const community = await Community.findOne({
    _id: communityId,
    status: "active",
  })
    .select("_id ownerId")
    .lean<{ _id: Types.ObjectId; ownerId: Types.ObjectId } | null>();

  if (!community) {
    return { status: "not-found" as const };
  }

  if (new Types.ObjectId(String(community.ownerId)).equals(userId)) {
    return { status: "owner" as const };
  }

  const result = await CommunityMember.deleteOne({
    communityId,
    userId,
    status: "active",
  });

  if (result.deletedCount === 0) {
    return { status: "not-member" as const };
  }

  return { status: "left" as const };
};

// Retrieve an active membership record for server-side permission checks.
export const getActiveCommunityMembership = async (
  communityId: Types.ObjectId,
  userId: Types.ObjectId,
) => {
  await connectToDatabase();

  return CommunityMember.findOne({
    communityId,
    userId,
    status: "active",
  }).lean();
};

export const getCommunityMembership = async (
  communityId: Types.ObjectId,
  userId: Types.ObjectId,
) => {
  await connectToDatabase();

  return CommunityMember.findOne({
    communityId,
    userId,
  }).lean();
};

// Retrieve the active member count, including the Community Owner.
export const getCommunityMemberCount = async (communityId: Types.ObjectId) => {
  await connectToDatabase();

  const [activeMemberCount] = await CommunityMember.aggregate<{
    total: number;
  }>([
    {
      $match: {
        communityId,
        status: "active",
      },
    },
    {
      $count: "total",
    },
  ]);

  return activeMemberCount?.total ? activeMemberCount.total + 1 : 1;
};

// Retrieve all active communities a user owns or has an active membership in.
export const getJoinedCommunitiesByUserId = async (userId: Types.ObjectId) => {
  await connectToDatabase();

  const memberships = await CommunityMember.find({
    userId,
    status: "active",
  })
    .select("communityId")
    .lean<{ communityId: Types.ObjectId }[]>();

  const memberCommunityIds = memberships.map((m) => m.communityId);

  const communities = await Community.find({
    status: "active",
    $or: [
      { ownerId: userId },
      ...(memberCommunityIds.length > 0
        ? [{ _id: { $in: memberCommunityIds } }]
        : []),
    ],
  })
    .select("_id publicId name")
    .sort({ name: 1 })
    .lean<{ _id: Types.ObjectId; publicId: string; name: string }[]>();

  return communities.map((community) => ({
    id: String(community._id),
    publicId: community.publicId,
    name: community.name,
  }));
};
