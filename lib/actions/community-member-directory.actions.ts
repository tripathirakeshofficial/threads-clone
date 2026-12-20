"use server";

import { Types } from "mongoose";

import { getActiveCommunityMembership } from "@/database/actions/community-membership.actions";
import { getCommunityByPublicId } from "@/database/actions/community.actions";
import { getCommunityMemberDirectory } from "@/database/actions/community-member-directory.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

const getAuthenticatedDatabaseUser = async () => {
  const { userId } = await (await import("@clerk/nextjs/server")).auth();

  if (!userId) {
    return null;
  }

  return getUserByClerkId(userId);
};

// Retrieve Community members after enforcing visibility permissions.
export const fetchCommunityMemberDirectory = async (
  publicId: string,
  page = 1,
  limit = 12,
  searchTerm = "",
) => {
  try {
    if (
      typeof publicId !== "string" ||
      !publicId.trim() ||
      publicId.length > 100
    ) {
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

    if (!community) {
      return {
        success: false,
        message: "Community not found.",
        data: null,
      };
    }

    const communityRecord = community as unknown as {
      _id: Types.ObjectId;
      visibility: "public" | "private";
      ownerId: { _id: Types.ObjectId } | null;
    };

    const isOwner =
      communityRecord.ownerId !== null &&
      String(communityRecord.ownerId._id) === String(user._id);

    if (communityRecord.visibility === "private" && !isOwner) {
      const membership = await getActiveCommunityMembership(
        communityRecord._id,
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
      communityRecord._id,
      communityRecord.ownerId!._id,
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
