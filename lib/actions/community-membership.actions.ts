"use server";

import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import {
  getCommunityMembership,
  joinCommunity as joinCommunityInDatabase,
  leaveCommunity as leaveCommunityInDatabase,
} from "@/database/actions/community-membership.actions";
import { getCommunityByPublicId } from "@/database/actions/community.actions";
import {
  getAuthenticatedDatabaseUser,
  isValidCommunityId,
} from "@/lib/actions/community.helpers";

interface CommunityRecord {
  _id: Types.ObjectId;
  ownerId: {
    _id: Types.ObjectId;
  } | null;
}

type MembershipContextResult =
  | {
      ok: true;
      normalizedPublicId: string;
      userId: Types.ObjectId;
      community: CommunityRecord;
    }
  | {
      ok: false;
      message: string;
    };

const JOIN_STATUS_MESSAGES: Record<string, string> = {
  active: "You have joined this Community.",
  pending: "Your membership request has been submitted.",
  banned: "You cannot join this Community.",
  owner: "You already own this Community.",
  "not-found": "Community is no longer available.",
};

const LEAVE_STATUS_MESSAGES: Record<string, string> = {
  left: "You have left this Community.",
  owner: "The Community owner cannot leave their own Community.",
  "not-member": "You are not an active member of this Community.",
  "not-found": "Community is no longer available.",
};

/**
 * Validates the community ID, authenticates the caller, and loads the target community.
 */
const resolveCommunityMembershipContext = async (
  publicId: string,
): Promise<MembershipContextResult> => {
  if (!isValidCommunityId(publicId)) {
    return { ok: false, message: "Invalid Community identifier." };
  }

  const normalizedPublicId = publicId.trim();
  const user = await getAuthenticatedDatabaseUser();

  if (!user) {
    return { ok: false, message: "Unauthorized or user profile not found." };
  }

  const community = await getCommunityByPublicId(normalizedPublicId);

  if (!community) {
    return { ok: false, message: "Community not found." };
  }

  return {
    ok: true,
    normalizedPublicId,
    userId: user._id,
    community: community as unknown as CommunityRecord,
  };
};

const revalidateCommunityMembershipPaths = (normalizedPublicId: string) => {
  revalidatePath("/communities");
  revalidatePath(`/communities/${normalizedPublicId}`);
};

// Retrieve the authenticated user's membership status in a Community.
export const fetchCommunityMembership = async (publicId: string) => {
  try {
    const context = await resolveCommunityMembershipContext(publicId);

    if (!context.ok) {
      return { success: false, message: context.message, data: null };
    }

    const { community, userId } = context;

    if (community.ownerId && String(community.ownerId._id) === String(userId)) {
      return {
        success: true,
        message: "Community owner.",
        data: { status: "owner" as const, role: "owner" as const },
      };
    }

    const membership = (await getCommunityMembership(
      community._id,
      userId,
    )) as { status: string; role: string } | null;

    if (membership) {
      return {
        success: true,
        message: "Membership retrieved successfully.",
        data: {
          status: membership.status,
          role: membership.role,
        },
      };
    }

    return {
      success: true,
      message: "No membership found.",
      data: { status: "none" as const, role: null },
    };
  } catch (error) {
    console.error("Failed to fetch community membership:", error);

    return {
      success: false,
      message: "Unable to retrieve membership. Please try again.",
      data: null,
    };
  }
};

// Join a public Community or request access to a private Community.
export const joinCommunity = async (publicId: string) => {
  try {
    const context = await resolveCommunityMembershipContext(publicId);

    if (!context.ok) {
      return { success: false, message: context.message, data: null };
    }

    const result = await joinCommunityInDatabase(
      context.community._id,
      context.userId,
    );

    if (result.status === "banned" || result.status === "not-found") {
      return {
        success: false,
        message: JOIN_STATUS_MESSAGES[result.status],
        data: result,
      };
    }

    if (result.status !== "owner") {
      revalidateCommunityMembershipPaths(context.normalizedPublicId);
    }

    return {
      success: true,
      message:
        JOIN_STATUS_MESSAGES[result.status] ?? "Membership status retrieved.",
      data: result,
    };
  } catch (error) {
    console.error("Failed to join community:", error);

    return {
      success: false,
      message: "Unable to process your membership request. Please try again.",
      data: null,
    };
  }
};

// Leave a Community by removing the authenticated user's active membership.
export const leaveCommunity = async (publicId: string) => {
  try {
    const context = await resolveCommunityMembershipContext(publicId);

    if (!context.ok) {
      return { success: false, message: context.message, data: null };
    }

    const result = await leaveCommunityInDatabase(
      context.community._id,
      context.userId,
    );

    if (result.status !== "left") {
      return {
        success: false,
        message:
          LEAVE_STATUS_MESSAGES[result.status] ??
          "Unable to leave this Community.",
        data: result,
      };
    }

    revalidateCommunityMembershipPaths(context.normalizedPublicId);

    return {
      success: true,
      message: LEAVE_STATUS_MESSAGES.left,
      data: result,
    };
  } catch (error) {
    console.error("Failed to leave community:", error);

    return {
      success: false,
      message: "Unable to leave this Community. Please try again.",
      data: null,
    };
  }
};
