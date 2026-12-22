import "server-only";

import connectToDatabase from "@/database";
import User, { type IUser } from "@/database/models/user.model";

export {
  searchUsers,
  searchUsersByName,
  searchUsersByUsername,
  type PaginatedUserSearchResult,
  type SearchUserResult,
} from "./user-search.actions";

type CreateUserInput = Pick<
  IUser,
  "clerkId" | "username" | "name" | "image"
> & {
  bio?: string;
};

type UpdateUserInput = Partial<
  Pick<IUser, "username" | "name" | "bio" | "image">
>;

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

// Return the subset of usernames that exist in the database (normalized lowercase).
export async function getExistingUsernames(
  usernames: string[],
): Promise<string[]> {
  const normalized = Array.from(
    new Set(
      usernames
        .map((username) => username.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  if (normalized.length === 0) {
    return [];
  }

  await connectToDatabase();

  const users = await User.find({ username: { $in: normalized } })
    .select("username -_id")
    .lean<{ username: string }[]>();

  const existing = new Set(users.map((user) => user.username));

  return normalized.filter((username) => existing.has(username));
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

  const normalizedUpdates: UpdateUserInput = {
    ...updates,
    ...(updates.username !== undefined && {
      username: updates.username.trim().toLowerCase(),
    }),
  };

  return User.findOneAndUpdate(
    { clerkId },
    { $set: normalizedUpdates },
    {
      new: true,
      runValidators: true,
    },
  );
}
