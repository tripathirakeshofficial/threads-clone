"use server";

import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import {
  getCommunityMemberDirectory,
  updateCommunityMemberRole as updateCommunityMemberRoleInDatabase,
} from "@/database/actions/community-member-directory.actions";
import { getActiveCommunityMembership } from "@/database/actions/community-membership.actions";
import { getCommunityByPublicId } from "@/database/actions/community.actions";
import type { CommunityMemberRole } from "@/database/models/community-member.model";
import {
  canManageCommunityRequests,
  getAuthenticatedDatabaseUser,
  isValidCommunityId,
  isValidDatabaseUserId,
} from "@/lib/actions/community.helpers";

const ASSIGNABLE_ROLES: readonly CommunityMemberRole[] = [
  "admin",
  "moderator",
  "member",
];

const isAssignableRole = (role: unknown): role is CommunityMemberRole =>
  typeof role === "string" &&
  ASSIGNABLE_ROLES.includes(role as CommunityMemberRole);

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
    const membership = isOwner
      ? null
      : await getActiveCommunityMembership(community._id, user._id);

    if (community.visibility === "private" && !isOwner && !membership) {
      return {
        success: false,
        message: "You must be an active member to view this directory.",
        data: null,
      };
    }

    const canManageRoles = isOwner || membership?.role === "admin";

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
      data: JSON.parse(
        JSON.stringify({
          ...directory,
          canManageRoles,
          currentUserId: String(user._id),
        }),
      ),
    };
  } catch {
    return {
      success: false,
      message: "Unable to retrieve Community members. Please try again.",
      data: null,
    };
  }
};

// Promote or demote an active Community member (owner or active admin only).
export const updateCommunityMemberRole = async (
  publicId: string,
  targetUserId: string,
  role: unknown,
) => {
  try {
    if (!isValidCommunityId(publicId)) {
      return {
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      };
    }

    if (!isValidDatabaseUserId(targetUserId)) {
      return {
        success: false,
        message: "Invalid member identifier.",
        data: null,
      };
    }

    if (!isAssignableRole(role)) {
      return {
        success: false,
        message: "Invalid member role.",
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

    const normalizedPublicId = publicId.trim();
    const community = await getCommunityByPublicId(normalizedPublicId);

    if (!community || !community.ownerId) {
      return {
        success: false,
        message: "Community not found.",
        data: null,
      };
    }

    const canManage = await canManageCommunityRequests(community, user._id);

    if (!canManage) {
      return {
        success: false,
        message: "You do not have permission to manage member roles.",
        data: null,
      };
    }

    if (String(community.ownerId._id) === targetUserId) {
      return {
        success: false,
        message: "The Community owner's role cannot be changed.",
        data: null,
      };
    }

    if (String(user._id) === targetUserId) {
      return {
        success: false,
        message: "You cannot change your own role.",
        data: null,
      };
    }

    const updatedMembership = await updateCommunityMemberRoleInDatabase(
      community._id,
      new Types.ObjectId(targetUserId),
      role,
    );

    if (!updatedMembership) {
      return {
        success: false,
        message: "Active member not found in this Community.",
        data: null,
      };
    }

    revalidatePath(`/communities/${normalizedPublicId}`);

    return {
      success: true,
      message: "Member role updated successfully.",
      data: {
        userId: targetUserId,
        role,
      },
    };
  } catch {
    return {
      success: false,
      message: "Unable to update member role. Please try again.",
      data: null,
    };
  }
};
