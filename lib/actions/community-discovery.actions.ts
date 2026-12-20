"use server";

import { auth } from "@clerk/nextjs/server";

import {
  getJoinedCommunities,
  getSuggestedCommunities,
} from "@/database/actions/community-discovery.actions";
import { getExploreCommunities } from "@/database/actions/community.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { CommunityListValidation } from "@/lib/validations/community";

const getAuthenticatedDatabaseUser = async () => {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  return getUserByClerkId(userId);
};

// Retrieve discoverable Communities with optional search and pagination.
export const fetchExploreCommunities = async (
  page = 1,
  limit = 12,
  searchTerm = "",
) => {
  try {
    const validation = CommunityListValidation.safeParse({
      page,
      limit,
      searchTerm,
    });

    if (!validation.success) {
      return {
        success: false,
        message: "Invalid Community listing parameters.",
        data: null,
      };
    }

    const user = await getAuthenticatedDatabaseUser();

    if (!user) {
      return {
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      };
    }

    const result = await getExploreCommunities(
      validation.data.page,
      validation.data.limit,
      validation.data.searchTerm,
    );

    return {
      success: true,
      message: "Communities retrieved successfully.",
      data: JSON.parse(JSON.stringify(result)),
    };
  } catch {
    return {
      success: false,
      message: "Unable to retrieve Communities. Please try again.",
      data: null,
    };
  }
};

// Retrieve Communities the authenticated user has actively joined.
export const fetchJoinedCommunities = async (
  page = 1,
  limit = 12,
  searchTerm = "",
) => {
  try {
    const validation = CommunityListValidation.safeParse({
      page,
      limit,
      searchTerm,
    });

    if (!validation.success) {
      return {
        success: false,
        message: "Invalid Community listing parameters.",
        data: null,
      };
    }

    const user = await getAuthenticatedDatabaseUser();

    if (!user) {
      return {
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      };
    }

    const result = await getJoinedCommunities(
      user._id,
      validation.data.page,
      validation.data.limit,
      validation.data.searchTerm,
    );

    return {
      success: true,
      message: "Joined Communities retrieved successfully.",
      data: JSON.parse(JSON.stringify(result)),
    };
  } catch {
    return {
      success: false,
      message: "Unable to retrieve joined Communities. Please try again.",
      data: null,
    };
  }
};

// Retrieve Communities the authenticated user has not joined or requested.
export const fetchSuggestedCommunities = async (
  page = 1,
  limit = 12,
  searchTerm = "",
) => {
  try {
    const validation = CommunityListValidation.safeParse({
      page,
      limit,
      searchTerm,
    });

    if (!validation.success) {
      return {
        success: false,
        message: "Invalid Community listing parameters.",
        data: null,
      };
    }

    const user = await getAuthenticatedDatabaseUser();

    if (!user) {
      return {
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      };
    }

    const result = await getSuggestedCommunities(
      user._id,
      validation.data.page,
      validation.data.limit,
      validation.data.searchTerm,
    );

    return {
      success: true,
      message: "Suggested Communities retrieved successfully.",
      data: JSON.parse(JSON.stringify(result)),
    };
  } catch {
    return {
      success: false,
      message: "Unable to retrieve suggested Communities. Please try again.",
      data: null,
    };
  }
};

