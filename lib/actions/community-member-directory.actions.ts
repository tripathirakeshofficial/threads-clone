"use server";

import { getCommunityMemberDirectory } from "@/database/actions/community-member-directory.actions";
import { getActiveCommunityMembership } from "@/database/actions/community-membership.actions";
import { getCommunityByPublicId } from "@/database/actions/community.actions";
import {
  getAuthenticatedDatabaseUser,
  isValidCommunityId,
} from "@/lib/actions/community.helpers";

// Retrieve Community members after enforcing visibility permissions.
export const fetchCommunityMemberDirectory = async (
  publicId: string,
  page = 1,
  limit = 12,
  searchTerm = "",
) => {
  try {
    if (!isValidCommunityId(publicId)) {
      return {
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      };
    }

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      return {
        success: false,
        message: "Invalid pagination parameters.",
        data: null,
      };
    }

    if (typeof searchTerm !== "string" || searchTerm.length > 100) {
      return {
        success: false,
        message: "Invalid search term.",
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

    const community = await getCommunityByPublicId(publicId.trim());

    if (!community || !community.ownerId) {
      return {
        success: false,
        message: "Community not found.",
        data: null,
      };
    }

    const isOwner = String(community.ownerId._id) === String(user._id);

    if (community.visibility === "private" && !isOwner) {
      const membership = await getActiveCommunityMembership(
        community._id,
        user._id,
      );

      if (!membership) {
        return {
          success: false,
          message: "You must be an active member to view this directory.",
          data: null,
        };
      }
    }

    const directory = await getCommunityMemberDirectory(
      community._id,
      community.ownerId._id,
      page,
      limit,
      searchTerm,
    );

    return {
      success: true,
      message: "Community members retrieved successfully.",
      data: JSON.parse(JSON.stringify(directory)),
    };
  } catch {
    return {
      success: false,
      message: "Unable to retrieve Community members. Please try again.",
      data: null,
    };
  }
};
