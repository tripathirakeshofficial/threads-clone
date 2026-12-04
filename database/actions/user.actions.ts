import "server-only";

import { type PipelineStage, type Types } from "mongoose";

import connectToDatabase from "@/database";
import User, { type IUser } from "@/database/models/user.model";

type CreateUserInput = Pick<
  IUser,
  "clerkId" | "username" | "name" | "image"
> & {
  bio?: string;
};

type UpdateUserInput = Partial<
  Pick<IUser, "username" | "name" | "bio" | "image">
>;

interface SearchUserResult {
  _id: Types.ObjectId;
  name: string;
  username: string;
  image: string;
}

interface PaginatedUserSearchResult {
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

// Find a user using their authenticated Clerk ID.
export async function getUserByClerkId(clerkId: string) {
  await connectToDatabase();

  return User.findOne({ clerkId });
}

// Find a user by their public username.
export async function getUserByUsername(username: string) {
  await connectToDatabase();

  return User.findOne({ username: username.trim().toLowerCase() });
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

  await connectToDatabase();

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  const filter = {
    name: { $regex: escapedSearchTerm, $options: "i" },
  };

  const [results, total] = await Promise.all([
    User.aggregate<SearchUserResult>([
      { $match: filter },
      ...buildUserSearchSortStage("name", normalizedSearchTerm),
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

  await connectToDatabase();

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);
  const searchRegex = { $regex: escapedSearchTerm, $options: "i" };

  const filter = {
    username: searchRegex,
    $nor: [{ name: searchRegex }],
  };

  const [results, total] = await Promise.all([
    User.aggregate<SearchUserResult>([
      { $match: filter },
      ...buildUserSearchSortStage("username", normalizedSearchTerm),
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
}

// Create a new application user.
export async function createUser(userData: CreateUserInput) {
  await connectToDatabase();

  return User.create({
    ...userData,
    username: userData.username.trim().toLowerCase(),
  });
}

// Update an existing user's profile using their Clerk ID.
export async function updateUserProfile(
  clerkId: string,
  updates: UpdateUserInput,
) {
  if (Object.keys(updates).length === 0) {
    return null;
  }

  await connectToDatabase();

  return User.findOneAndUpdate(
    { clerkId },
    { $set: updates },
    {
      new: true,
      runValidators: true,
    },
  );
}
