"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import {
  getActiveCommunityMembership,
  getCommunityMemberCount,
} from "@/database/actions/community-membership.actions";
import {
  createCommunity as createCommunityInDatabase,
  getCommunityByPublicId,
  updateCommunity as updateCommunityInDatabase,
} from "@/database/actions/community.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { CommunityValidation } from "@/lib/validations/community";

const getAuthenticatedDatabaseUser = async () => {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  return getUserByClerkId(userId);
};

// Create a Community owned by the authenticated database user.
export const createCommunity = async (data: unknown) => {
  try {
    const validation = CommunityValidation.safeParse(data);

    if (!validation.success) {
      return {
        success: false,
        message: "Invalid Community information. Please check your inputs.",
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

    const community = await createCommunityInDatabase({
      ...validation.data,
      ownerId: user._id,
    });

    revalidatePath("/communities");

    return {
      success: true,
      message: "Community created successfully.",
      data: JSON.parse(JSON.stringify(community)),
    };
  } catch {
    return {
      success: false,
      message: "Unable to create Community. Please try again.",
      data: null,
    };
  }
};

// Retrieve a Community by its public identifier, including its member count.
export const fetchCommunityByPublicId = async (publicId: string) => {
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

    const memberCount = await getCommunityMemberCount(communityRecord._id);

    return {
      success: true,
      message: "Community retrieved successfully.",
      data: JSON.parse(
        JSON.stringify({
          ...community,
          memberCount,
        }),
      ),
    };
  } catch {
    return {
      success: false,
      message: "Unable to retrieve Community. Please try again.",
      data: null,
    };
  }
};

// Update a Community after verifying the authenticated user's permissions.
export const updateCommunity = async (publicId: string, data: unknown) => {
  try {
    if (typeof publicId !== "string" || !publicId.trim()) {
      return {
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      };
    }

    const validation = CommunityValidation.safeParse(data);

    if (!validation.success) {
      return {
        success: false,
        message: "Invalid Community information. Please check your inputs.",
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
      ownerId: { _id: Types.ObjectId };
    };

    const isOwner = String(communityRecord.ownerId._id) === String(user._id);

    if (!isOwner) {
      const membership = (await getActiveCommunityMembership(
        communityRecord._id,
        user._id,
      )) as { role: string } | null;

      if (!membership || membership.role !== "admin") {
        return {
          success: false,
          message: "You do not have permission to edit this Community.",
          data: null,
        };
      }
    }

    const updatedCommunity = await updateCommunityInDatabase(
      communityRecord._id,
      validation.data,
    );

    if (!updatedCommunity) {
      return {
        success: false,
        message: "Unable to update Community. It may no longer be available.",
        data: null,
      };
    }

    revalidatePath("/communities");
    revalidatePath(`/communities/${publicId.trim()}`);

    return {
      success: true,
      message: "Community updated successfully.",
      data: JSON.parse(JSON.stringify(updatedCommunity)),
    };
  } catch {
    return {
      success: false,
      message: "Unable to update Community. Please try again.",
      data: null,
    };
  }
};
