import "server-only";

import { type PipelineStage, type Types } from "mongoose";

import connectToDatabase from "@/database";
import Thread from "@/database/models/thread.model";
import User, { type IUser } from "@/database/models/user.model";

export interface SearchUserResult {
  _id: Types.ObjectId;
  name: string;
  username: string;
  image: string;
}

export interface PaginatedUserSearchResult {
  results: SearchUserResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Escape special regex characters before using user input in a search.
const escapeSearchTerm = (searchTerm: string): string =>
  searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Normalize an optional @ prefix before searching usernames.
const normalizeUsernameSearchTerm = (searchTerm: string): string =>
  searchTerm.trim().replace(/^@/, "");

// Build a relevance-based sorting pipeline for user search results.
const buildUserSearchSortStage = (
  field: "name" | "username",
  searchTerm: string,
): PipelineStage[] => {
  const escapedSearchTerm = escapeSearchTerm(searchTerm);

  return [
    {
      $addFields: {
        _matchRank: {
          $cond: [
            {
              $regexMatch: {
                input: `$${field}`,
                regex: `^${escapedSearchTerm}$`,
                options: "i",
              },
            },
            0,
            {
              $cond: [
                {
                  $regexMatch: {
                    input: `$${field}`,
                    regex: `^${escapedSearchTerm}`,
                    options: "i",
                  },
                },
                1,
                2,
              ],
            },
          ],
        },
        _matchPosition: {
          $let: {
            vars: {
              match: {
                $regexFind: {
                  input: `$${field}`,
                  regex: escapedSearchTerm,
                  options: "i",
                },
              },
            },
            in: {
              $ifNull: ["$$match.idx", 2147483647],
            },
          },
        },
      },
    },
    {
      $sort: {
        _matchRank: 1,
        _matchPosition: 1,
        username: 1,
        _id: 1,
      },
    },
  ];
};

// Shared relevance-ranked pagination query for name and username searches.
const runPaginatedUserSearch = async (
  field: "name" | "username",
  normalizedSearchTerm: string,
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<PaginatedUserSearchResult> => {
  await connectToDatabase();

  const [results, total] = await Promise.all([
    User.aggregate<SearchUserResult>([
      { $match: filter },
      ...buildUserSearchSortStage(field, normalizedSearchTerm),
      { $skip: (page - 1) * limit },
      { $limit: limit },
      {
        $project: {
          name: 1,
          username: 1,
          image: 1,
        },
      },
    ]),
    User.countDocuments(filter),
  ]);

  return {
    results,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
};

// Retrieve suggested public user profiles excluding the current user,
// sorted by (threads posted + mentions posted) descending.
export async function getSuggestedUsers(
  currentUserId: IUser["_id"],
  limit = 5,
): Promise<SearchUserResult[]> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit) || 5, 1), 20);

  await connectToDatabase();

  const candidates = await User.find({ _id: { $ne: currentUserId } })
    .select("name username image")
    .lean<SearchUserResult[]>();

  if (candidates.length === 0) {
    return [];
  }

  const candidateIds = candidates.map((user) => user._id);

  const threadStats = await Thread.aggregate<{
    _id: Types.ObjectId;
    threadsCount: number;
    mentionsCount: number;
  }>([
    {
      $match: {
        author: { $in: candidateIds },
      },
    },
    {
      $group: {
        _id: "$author",
        threadsCount: { $sum: 1 },
        mentionsCount: {
          $sum: { $size: { $ifNull: ["$mentions", []] } },
        },
      },
    },
  ]);

  const scoreByUserId = new Map<string, number>();
  for (const stat of threadStats) {
    scoreByUserId.set(
      String(stat._id),
      (stat.threadsCount ?? 0) + (stat.mentionsCount ?? 0),
    );
  }

  return candidates
    .sort((a, b) => {
      const scoreA = scoreByUserId.get(String(a._id)) ?? 0;
      const scoreB = scoreByUserId.get(String(b._id)) ?? 0;

      if (scoreB !== scoreA) {
        return scoreB - scoreA;
      }

      const usernameCompare = a.username.localeCompare(b.username);
      if (usernameCompare !== 0) {
        return usernameCompare;
      }

      return String(b._id).localeCompare(String(a._id));
    })
    .slice(0, safeLimit);
}

// Search public user profiles by name or username.
// Kept temporarily for compatibility with the existing search API.
export async function searchUsers(
  searchTerm: string,
  currentUserId: IUser["_id"],
): Promise<SearchUserResult[]> {
  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return [];
  }

  await connectToDatabase();

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  return User.find({
    _id: { $ne: currentUserId },
    $or: [
      { name: { $regex: escapedSearchTerm, $options: "i" } },
      { username: { $regex: escapedSearchTerm, $options: "i" } },
    ],
  })
    .select("name username image")
    .sort({ username: 1 })
    .limit(20)
    .lean<SearchUserResult[]>();
}

// Search public profiles by display name with relevance-based pagination.
export async function searchUsersByName(
  searchTerm: string,
  page = 1,
  limit = 20,
): Promise<PaginatedUserSearchResult> {
  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return { results: [], total: 0, page, limit, totalPages: 0 };
  }

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  return runPaginatedUserSearch(
    "name",
    normalizedSearchTerm,
    { name: { $regex: escapedSearchTerm, $options: "i" } },
    page,
    limit,
  );
}

// Search public profiles by username, excluding profiles already
// represented in the display-name search category.
export async function searchUsersByUsername(
  searchTerm: string,
  page = 1,
  limit = 20,
): Promise<PaginatedUserSearchResult> {
  const normalizedSearchTerm = normalizeUsernameSearchTerm(searchTerm);

  if (!normalizedSearchTerm) {
    return { results: [], total: 0, page, limit, totalPages: 0 };
  }

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);
  const searchRegex = { $regex: escapedSearchTerm, $options: "i" };

  return runPaginatedUserSearch(
    "username",
    normalizedSearchTerm,
    {
      username: searchRegex,
      $nor: [{ name: searchRegex }],
    },
    page,
    limit,
  );
}
