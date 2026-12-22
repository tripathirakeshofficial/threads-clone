import "server-only";

import { Types, type PipelineStage } from "mongoose";

import connectToDatabase from "@/database";
import CommunityMember, {
  type CommunityMemberRole,
} from "@/database/models/community-member.model";
import User from "@/database/models/user.model";

const MAX_PAGE = 1000;
const MAX_LIMIT = 50;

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
  bio?: string;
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
  members?: AggregatedMember[];
}

const buildMembershipDirectoryPipeline = (
  communityId: Types.ObjectId,
  ownerId: Types.ObjectId,
  escapedSearchTerm: string,
  memberSkip: number,
  membersPerPage: number,
): PipelineStage[] => {
  const pipeline: PipelineStage[] = [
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
    { $unwind: "$user" },
  ];

  if (escapedSearchTerm) {
    pipeline.push({
      $match: {
        $or: [
          { "user.name": { $regex: escapedSearchTerm, $options: "i" } },
          { "user.username": { $regex: escapedSearchTerm, $options: "i" } },
        ],
      },
    });
  }

  const facetStage: Record<string, PipelineStage.FacetPipelineStage[]> = {
    metadata: [{ $count: "total" }],
  };

  // Avoid passing $limit: 0 to MongoDB when page 1 with limit 1 is filled by the owner.
  if (membersPerPage > 0) {
    facetStage.members = [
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
    ];
  }

  pipeline.push({ $sort: { joinedAt: -1, _id: -1 } }, { $facet: facetStage });

  return pipeline;
};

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
    ? Math.min(MAX_PAGE, Math.max(1, Math.floor(page)))
    : 1;

  const normalizedLimit = Number.isFinite(limit)
    ? Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)))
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

  const owner = await User.findOne({
    _id: ownerId,
    ...ownerSearchFilter,
  })
    .select("_id name username image bio")
    .lean<OwnerRecord | null>();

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

  const [directoryResult] =
    await CommunityMember.aggregate<MembershipAggregationResult>(
      buildMembershipDirectoryPipeline(
        communityId,
        ownerId,
        escapedSearchTerm,
        memberSkip,
        membersPerPage,
      ),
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

// Update an active Community member's role.
export const updateCommunityMemberRole = async (
  communityId: Types.ObjectId,
  targetUserId: Types.ObjectId,
  role: CommunityMemberRole,
) => {
  await connectToDatabase();

  return CommunityMember.findOneAndUpdate(
    {
      communityId,
      userId: targetUserId,
      status: "active",
    },
    {
      $set: { role },
    },
    {
      new: true,
      runValidators: true,
    },
  ).lean();
};
