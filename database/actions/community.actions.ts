import "server-only";

import { Types } from "mongoose";
import { randomBytes } from "node:crypto";

import connectToDatabase from "@/database";
import { getCommunityMemberCounts } from "@/database/actions/community-discovery.actions";
import Community, {
  type CommunityStatus,
  type CommunityVisibility,
} from "@/database/models/community.model";

export interface PopulatedCommunityOwner {
  _id: Types.ObjectId;
  name: string;
  username: string;
  image: string;
}

export interface PopulatedCommunity {
  _id: Types.ObjectId;
  publicId: string;
  name: string;
  description: string;
  image: string;
  rules: string[];
  visibility: CommunityVisibility;
  ownerId: PopulatedCommunityOwner | null;
  status: CommunityStatus;
  createdAt: Date;
  updatedAt: Date;
}

const MAX_PUBLIC_ID_ATTEMPTS = 3;

// Escape special regex characters before using user input in a search.
const escapeSearchTerm = (searchTerm: string): string =>
  searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Identify duplicate-key errors specifically affecting the public ID.
const isPublicIdDuplicateError = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const mongoError = error as {
    code?: unknown;
    keyPattern?: Record<string, unknown>;
  };

  return (
    mongoError.code === 11000 && mongoError.keyPattern?.publicId !== undefined
  );
};

// Create a Community with a collision-resistant public identifier.
export const createCommunity = async (data: {
  name: string;
  description?: string;
  image?: string;
  rules?: string[];
  visibility: CommunityVisibility;
  ownerId: Types.ObjectId;
}) => {
  await connectToDatabase();

  for (let attempt = 1; ; attempt++) {
    try {
      return await Community.create({
        publicId: randomBytes(12).toString("base64url"),
        name: data.name,
        description: data.description ?? "",
        image: data.image ?? "",
        rules: data.rules ?? [],
        visibility: data.visibility,
        ownerId: data.ownerId,
      });
    } catch (error) {
      if (
        !isPublicIdDuplicateError(error) ||
        attempt >= MAX_PUBLIC_ID_ATTEMPTS
      ) {
        throw error;
      }
    }
  }
};

export const getCommunityByPublicId = async (publicId: string) => {
  await connectToDatabase();

  return Community.findOne({
    publicId,
    status: "active",
  })
    .populate("ownerId", "name username image")
    .lean<PopulatedCommunity | null>();
};

export const getCommunityById = async (communityId: Types.ObjectId) => {
  await connectToDatabase();

  return Community.findOne({
    _id: communityId,
    status: "active",
  })
    .populate("ownerId", "name username image")
    .lean<PopulatedCommunity | null>();
};

export const updateCommunity = async (
  communityId: Types.ObjectId,
  data: {
    name?: string;
    description?: string;
    image?: string;
    rules?: string[];
    visibility?: CommunityVisibility;
  },
) => {
  await connectToDatabase();

  return Community.findOneAndUpdate(
    {
      _id: communityId,
      status: "active",
    },
    {
      $set: data,
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .populate("ownerId", "name username image")
    .lean<PopulatedCommunity | null>();
};

export const getExploreCommunities = async (
  page = 1,
  limit = 12,
  searchTerm = "",
) => {
  await connectToDatabase();

  const normalizedPage = Number.isFinite(page)
    ? Math.max(1, Math.floor(page))
    : 1;

  const normalizedLimit = Number.isFinite(limit)
    ? Math.min(50, Math.max(1, Math.floor(limit)))
    : 12;

  const normalizedSearchTerm = searchTerm.trim();

  const filter: Record<string, unknown> = {
    status: "active",
  };

  if (normalizedSearchTerm) {
    const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

    filter.$or = [
      { name: { $regex: escapedSearchTerm, $options: "i" } },
      { description: { $regex: escapedSearchTerm, $options: "i" } },
    ];
  }

  const [communities, total] = await Promise.all([
    Community.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .populate("ownerId", "name username image")
      .skip((normalizedPage - 1) * normalizedLimit)
      .limit(normalizedLimit)
      .lean<PopulatedCommunity[]>(),
    Community.countDocuments(filter),
  ]);

  const memberCounts = await getCommunityMemberCounts(communities);

  const communitiesWithCounts = communities.map((community) => ({
    ...community,
    memberCount: memberCounts[String(community._id)] ?? 1,
  }));

  return {
    communities: communitiesWithCounts,
    total,
    page: normalizedPage,
    limit: normalizedLimit,
    totalPages: Math.ceil(total / normalizedLimit),
  };
};
