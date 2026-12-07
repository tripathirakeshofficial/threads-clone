import "server-only";

import { Types, type PipelineStage } from "mongoose";

import connectToDatabase from "@/database";
import CommunityMember from "@/database/models/community-member.model";
import User from "@/database/models/user.model";

// Escape special regex characters before using user input in a search.
const escapeSearchTerm = (searchTerm: string): string =>
  searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface CommunityDirectoryMember {
  userId: string;
  name: string;
  username: string;
  image: string;
  bio: string;
  role: "owner" | "admin" | "moderator" | "member";
  joinedAt: Date | null;
}

interface CommunityDirectoryResult {
  members: CommunityDirectoryMember[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface OwnerRecord {
  _id: Types.ObjectId;
  name: string;
  username: string;
  image: string;
  bio: string;
}

interface AggregatedMember {
  userId: Types.ObjectId;
  name: string;
  username: string;
  image: string;
  bio?: string;
  role: "admin" | "moderator" | "member";
  joinedAt: Date | null;
}

interface MembershipAggregationResult {
  metadata: { total: number }[];
  members: AggregatedMember[];
}

// Retrieve the owner and active members of a Community.
export const getCommunityMemberDirectory = async (
  communityId: Types.ObjectId,
  ownerId: Types.ObjectId,
  page = 1,
  limit = 12,
  searchTerm = "",
): Promise<CommunityDirectoryResult> => {
  await connectToDatabase();

  const normalizedPage = Number.isFinite(page)
    ? Math.max(1, Math.floor(page))
    : 1;

  const normalizedLimit = Number.isFinite(limit)
    ? Math.min(50, Math.max(1, Math.floor(limit)))
    : 12;

  const normalizedSearchTerm = searchTerm.trim().replace(/^@/, "");
  const escapedSearchTerm = normalizedSearchTerm
    ? escapeSearchTerm(normalizedSearchTerm)
    : "";

  const ownerSearchFilter = escapedSearchTerm
    ? {
        $or: [
          { name: { $regex: escapedSearchTerm, $options: "i" } },
          { username: { $regex: escapedSearchTerm, $options: "i" } },
        ],
      }
    : {};

  const ownerResult = await User.findOne({
    _id: ownerId,
    ...ownerSearchFilter,
  })
    .select("_id name username image bio")
    .lean();

  const owner = ownerResult as unknown as OwnerRecord | null;

  const ownerMember: CommunityDirectoryMember | null = owner
    ? {
        userId: String(owner._id),
        name: owner.name,
        username: owner.username,
        image: owner.image,
        bio: owner.bio ?? "",
        role: "owner",
        joinedAt: null,
      }
    : null;

  const membersPerPage =
    normalizedLimit - (normalizedPage === 1 && ownerMember ? 1 : 0);

  const memberSkip = Math.max(
    0,
    (normalizedPage - 1) * normalizedLimit - (ownerMember ? 1 : 0),
  );

  const membershipPipeline: PipelineStage[] = [
    {
      $match: {
        communityId,
        status: "active",
        userId: { $ne: ownerId },
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: "userId",
        foreignField: "_id",
        as: "user",
      },
    },
    {
      $unwind: "$user",
    },
  ];

  if (escapedSearchTerm) {
    membershipPipeline.push({
      $match: {
        $or: [
          { "user.name": { $regex: escapedSearchTerm, $options: "i" } },
          {
            "user.username": {
              $regex: escapedSearchTerm,
              $options: "i",
            },
          },
        ],
      },
    });
  }

  membershipPipeline.push(
    {
      $sort: {
        joinedAt: -1,
        _id: -1,
      },
    },
    {
      $facet: {
        metadata: [{ $count: "total" }],
        members: [
          { $skip: memberSkip },
          { $limit: membersPerPage },
          {
            $project: {
              _id: 0,
              userId: "$user._id",
              name: "$user.name",
              username: "$user.username",
              image: "$user.image",
              bio: "$user.bio",
              role: 1,
              joinedAt: 1,
            },
          },
        ],
      },
    },
  );

  const [directoryResult] =
    await CommunityMember.aggregate<MembershipAggregationResult>(
      membershipPipeline,
    );

  const membershipTotal = directoryResult?.metadata[0]?.total ?? 0;
  const total = membershipTotal + (ownerMember ? 1 : 0);

  const membershipMembers: CommunityDirectoryMember[] = (
    directoryResult?.members ?? []
  ).map((member) => ({
    userId: String(member.userId),
    name: member.name,
    username: member.username,
    image: member.image,
    bio: member.bio ?? "",
    role: member.role,
    joinedAt: member.joinedAt ?? null,
  }));

  const members = [
    ...(normalizedPage === 1 && ownerMember ? [ownerMember] : []),
    ...membershipMembers,
  ];

  return {
    members,
    total,
    page: normalizedPage,
    limit: normalizedLimit,
    totalPages: Math.ceil(total / normalizedLimit),
  };
};
