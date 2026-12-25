import "server-only";

import { type Types } from "mongoose";

import connectToDatabase from "@/database";
import Community from "@/database/models/community.model";
import Thread from "@/database/models/thread.model";

export const MIN_HASHTAG_SEARCH_LENGTH = 3;
export const MAX_HASHTAG_SEARCH_LENGTH = 50;
export const DEFAULT_HASHTAG_LIMIT = 5;
export const MAX_HASHTAG_LIMIT = 10;

export interface HashtagSuggestion {
  tag: string;
  count: number;
}

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const normalizeHashtagQuery = (value: string): string =>
  value.trim().replace(/^#/, "").toLowerCase();

const getPrivateCommunityIds = async (): Promise<Types.ObjectId[]> => {
  const privateCommunities = await Community.find({ visibility: "private" })
    .select("_id")
    .lean<{ _id: Types.ObjectId }[]>();

  return privateCommunities.map((community) => community._id);
};

// Retrieve top hashtags across non-private threads and replies,
// excluding hashtags from private communities.
export async function getTrendingHashtags(
  limit = DEFAULT_HASHTAG_LIMIT,
): Promise<HashtagSuggestion[]> {
  const safeLimit = Math.min(
    Math.max(Math.trunc(limit) || DEFAULT_HASHTAG_LIMIT, 1),
    MAX_HASHTAG_LIMIT,
  );

  await connectToDatabase();

  const privateCommunityIds = await getPrivateCommunityIds();

  return Thread.aggregate<HashtagSuggestion>([
    {
      $match: {
        hashtags: { $exists: true, $ne: [] },
        ...(privateCommunityIds.length > 0
          ? { communityId: { $nin: privateCommunityIds } }
          : {}),
      },
    },
    { $unwind: "$hashtags" },
    {
      $group: {
        _id: "$hashtags",
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1, _id: 1 } },
    { $limit: safeLimit },
    {
      $project: {
        _id: 0,
        tag: "$_id",
        count: 1,
      },
    },
  ]);
}

// Suggest existing hashtags from non-private threads and replies matching a prefix,
// ordered by usage count descending and alphabetically on ties.
export async function searchHashtags(
  query: string,
  limit = DEFAULT_HASHTAG_LIMIT,
): Promise<HashtagSuggestion[]> {
  const normalized = normalizeHashtagQuery(query);

  if (
    normalized.length < MIN_HASHTAG_SEARCH_LENGTH ||
    normalized.length > MAX_HASHTAG_SEARCH_LENGTH ||
    !/^[a-z0-9_]+$/.test(normalized)
  ) {
    return [];
  }

  const safeLimit = Math.min(
    Math.max(Math.trunc(limit) || DEFAULT_HASHTAG_LIMIT, 1),
    MAX_HASHTAG_LIMIT,
  );

  // Stored hashtags are lowercase, so an anchored case-sensitive regex can use the index.
  const prefixRegex = new RegExp(`^${escapeRegex(normalized)}`);

  await connectToDatabase();

  const privateCommunityIds = await getPrivateCommunityIds();

  return Thread.aggregate<HashtagSuggestion>([
    {
      $match: {
        hashtags: prefixRegex,
        ...(privateCommunityIds.length > 0
          ? { communityId: { $nin: privateCommunityIds } }
          : {}),
      },
    },
    { $unwind: "$hashtags" },
    { $match: { hashtags: prefixRegex } },
    {
      $group: {
        _id: "$hashtags",
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1, _id: 1 } },
    { $limit: safeLimit },
    {
      $project: {
        _id: 0,
        tag: "$_id",
        count: 1,
      },
    },
  ]);
}
