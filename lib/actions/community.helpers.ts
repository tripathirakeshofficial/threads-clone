import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";

import { getCommunityMembership } from "@/database/actions/community-membership.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

// Retrieve the authenticated user's database profile.
export const getAuthenticatedDatabaseUser = async () => {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  return getUserByClerkId(userId);
};

// Validate a Community identifier.
export const isValidCommunityId = (publicId: string): boolean =>
  typeof publicId === "string" &&
  publicId.trim().length > 0 &&
  publicId.length <= 100;

// Validate a database user identifier.
export const isValidDatabaseUserId = (userId: string): boolean =>
  typeof userId === "string" && Types.ObjectId.isValid(userId);

// Check whether the authenticated user owns or actively administers a Community.
export const canManageCommunityRequests = async (
  community: {
    _id: Types.ObjectId;
    ownerId: { _id: Types.ObjectId } | null;
  },
  userId: Types.ObjectId,
): Promise<boolean> => {
  if (community.ownerId && String(community.ownerId._id) === String(userId)) {
    return true;
  }

  const membership = (await getCommunityMembership(community._id, userId)) as {
    status: string;
    role: string;
  } | null;

  return membership?.status === "active" && membership.role === "admin";
};
