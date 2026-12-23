import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import CommunityMember from "@/database/models/community-member.model";
import Community from "@/database/models/community.model";

// Escape special regex characters before using user input in a search.
const escapeSearchTerm = (searchTerm: string): string =>
  searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Build an optional name and description search filter.
const getSearchFilter = (searchTerm: string): Record<string, unknown> => {
  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return {};
  }

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  return {
    $or: [
      { name: { $regex: escapedSearchTerm, $options: "i" } },
      { description: { $regex: escapedSearchTerm, $options: "i" } },
    ],
  };
};

// Retrieve member counts for multiple Communities in one database operation.
export const getCommunityMemberCounts = async (
  communities: {
    _id: unknown;
  }[],
) => {
  await connectToDatabase();

  if (communities.length === 0) {
    return {};
  }

  const communityIds = communities.map(({ _id }) => _id);

  const memberCounts = await CommunityMember.aggregate([
    {
      $match: {
        communityId: { $in: communityIds },
        status: "active",
      },
    },
    {
      $group: {
        _id: "$communityId",
        total: { $sum: 1 },
      },
    },
  ]);

  const counts: Record<string, number> = {};

  communities.forEach((community) => {
    counts[String(community._id)] = 1;
  });

  memberCounts.forEach((membership) => {
    const communityId = String(membership._id);
    counts[communityId] = (counts[communityId] ?? 1) + membership.total;
  });

  return counts;
};

// Retrieve all active Communities for the Explore view and RightSidebar.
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

  const filter = {
    status: "active" as const,
    ...getSearchFilter(searchTerm),
  };

  const [communities, total] = await Promise.all([
    Community.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .populate("ownerId", "name username image")
      .skip((normalizedPage - 1) * normalizedLimit)
      .limit(normalizedLimit)
      .lean(),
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

// Retrieve Communities the user has actively joined, including owned Communities.
export const getJoinedCommunities = async (
  userId: Types.ObjectId,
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

  const membershipCommunityIds = await CommunityMember.distinct("communityId", {
    userId,
    status: "active",
  });

  const searchFilter = getSearchFilter(searchTerm);

  const filter = {
    status: "active" as const,
    $and: [
      {
        $or: [{ _id: { $in: membershipCommunityIds } }, { ownerId: userId }],
      },
      ...(Object.keys(searchFilter).length > 0 ? [searchFilter] : []),
    ],
  };

  const [communities, total] = await Promise.all([
    Community.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .populate("ownerId", "name username image")
      .skip((normalizedPage - 1) * normalizedLimit)
      .limit(normalizedLimit)
      .lean(),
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

// Retrieve Communities the user has not joined, requested, or been banned from.
export const getSuggestedCommunities = async (
  userId: Types.ObjectId,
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

  const excludedCommunityIds = await CommunityMember.distinct("communityId", {
    userId,
  });

  const filter = {
    status: "active" as const,
    ownerId: { $ne: userId },
    _id: { $nin: excludedCommunityIds },
    ...getSearchFilter(searchTerm),
  };

  const [communities, total] = await Promise.all([
    Community.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .populate("ownerId", "name username image")
      .skip((normalizedPage - 1) * normalizedLimit)
      .limit(normalizedLimit)
      .lean(),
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
