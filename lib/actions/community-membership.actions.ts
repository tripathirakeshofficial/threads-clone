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

// Retrieve the authenticated user's membership status in a Community.
export const fetchCommunityMembership = async (publicId: string) => {
  try {
    if (!isValidCommunityId(publicId)) {
      return {
        success: false,
        message: "Invalid Community identifier.",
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
      ownerId: {
        _id: Types.ObjectId;
      } | null;
    };

    if (
      communityRecord.ownerId &&
      String(communityRecord.ownerId._id) === String(user._id)
    ) {
      return {
        success: true,
        message: "Community owner.",
        data: { status: "owner" as const, role: "owner" as const },
      };
    }

    const membership = (await getCommunityMembership(
      communityRecord._id,
      user._id,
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
  } catch {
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
    if (!isValidCommunityId(publicId)) {
      return {
        success: false,
        message: "Invalid Community identifier.",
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
    };

    const result = await joinCommunityInDatabase(communityRecord._id, user._id);

    const messages: Record<string, string> = {
      active: "You have joined this Community.",
      pending: "Your membership request has been submitted.",
      banned: "You cannot join this Community.",
      owner: "You already own this Community.",
      "not-found": "Community is no longer available.",
    };

    if (result.status === "banned" || result.status === "not-found") {
      return {
        success: false,
        message: messages[result.status],
        data: result,
      };
    }

    revalidatePath("/communities");
    revalidatePath(`/communities/${publicId.trim()}`);

    return {
      success: true,
      message: messages[result.status] ?? "Membership status retrieved.",
      data: result,
    };
  } catch {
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
    if (!isValidCommunityId(publicId)) {
      return {
        success: false,
        message: "Invalid Community identifier.",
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
    };

    const result = await leaveCommunityInDatabase(
      communityRecord._id,
      user._id,
    );

    const messages: Record<string, string> = {
      left: "You have left this Community.",
      owner: "The Community owner cannot leave their own Community.",
      "not-member": "You are not an active member of this Community.",
      "not-found": "Community is no longer available.",
    };

    if (result.status !== "left") {
      return {
        success: false,
        message: messages[result.status] ?? "Unable to leave this Community.",
        data: result,
      };
    }

    revalidatePath("/communities");
    revalidatePath(`/communities/${publicId.trim()}`);

    return {
      success: true,
      message: messages.left,
      data: result,
    };
  } catch {
    return {
      success: false,
      message: "Unable to leave this Community. Please try again.",
      data: null,
    };
  }
};
