"use server";

import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import {
  approveCommunityRequest as approveCommunityRequestInDatabase,
  getPendingCommunityRequests,
  rejectCommunityRequest as rejectCommunityRequestInDatabase,
} from "@/database/actions/community-request.actions";
import { getCommunityByPublicId } from "@/database/actions/community.actions";
import {
  canManageCommunityRequests,
  getAuthenticatedDatabaseUser,
  isValidCommunityId,
  isValidDatabaseUserId,
} from "@/lib/actions/community.helpers";

const MAX_PAGE = 1000;
const MAX_LIMIT = 50;

interface CommunityRecord {
  _id: Types.ObjectId;
  ownerId: {
    _id: Types.ObjectId;
  } | null;
}

type AuthorizationResult =
  | {
      ok: true;
      normalizedPublicId: string;
      reviewerId: Types.ObjectId;
      communityId: Types.ObjectId;
    }
  | {
      ok: false;
      message: string;
    };

/**
 * Validates the community ID, authenticates the caller, and verifies
 * owner/admin permission to manage membership requests.
 */
const authorizeCommunityRequestManager = async (
  publicId: string,
  permissionErrorMessage: string,
): Promise<AuthorizationResult> => {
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

  const communityRecord = community as unknown as CommunityRecord;
  const hasPermission = await canManageCommunityRequests(
    communityRecord,
    user._id,
  );

  if (!hasPermission) {
    return { ok: false, message: permissionErrorMessage };
  }

  return {
    ok: true,
    normalizedPublicId,
    reviewerId: user._id,
    communityId: communityRecord._id,
  };
};

const revalidateCommunityRequestPaths = (normalizedPublicId: string) => {
  revalidatePath("/communities");
  revalidatePath(`/communities/${normalizedPublicId}`);
  revalidatePath(`/communities/${normalizedPublicId}/requests`);
};

// Retrieve pending membership requests for the Community Owner or an active Admin.
export const fetchPendingCommunityRequests = async (
  publicId: string,
  page = 1,
  limit = 20,
) => {
  try {
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > MAX_PAGE ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MAX_LIMIT
    ) {
      return {
        success: false,
        message: "Invalid pagination values.",
        data: null,
      };
    }

    const authResult = await authorizeCommunityRequestManager(
      publicId,
      "You do not have permission to view membership requests.",
    );

    if (!authResult.ok) {
      return { success: false, message: authResult.message, data: null };
    }

    const result = await getPendingCommunityRequests(
      authResult.communityId,
      page,
      limit,
    );

    return {
      success: true,
      message: "Membership requests retrieved successfully.",
      data: result,
    };
  } catch (error) {
    console.error("Failed to fetch pending community requests:", error);

    return {
      success: false,
      message: "Unable to retrieve membership requests. Please try again.",
      data: null,
    };
  }
};

// Approve a pending membership request.
export const approveCommunityRequest = async (
  publicId: string,
  applicantUserId: string,
) => {
  try {
    if (!isValidDatabaseUserId(applicantUserId)) {
      return {
        success: false,
        message: "Invalid applicant identifier.",
        data: null,
      };
    }

    const authResult = await authorizeCommunityRequestManager(
      publicId,
      "You do not have permission to approve membership requests.",
    );

    if (!authResult.ok) {
      return { success: false, message: authResult.message, data: null };
    }

    const result = await approveCommunityRequestInDatabase(
      authResult.communityId,
      new Types.ObjectId(applicantUserId.trim()),
      authResult.reviewerId,
    );

    if (result.status !== "approved") {
      const message =
        result.status === "not-found"
          ? "Community is no longer available."
          : "This membership request is no longer pending.";

      return { success: false, message, data: result };
    }

    revalidateCommunityRequestPaths(authResult.normalizedPublicId);

    return {
      success: true,
      message: "Membership request approved successfully.",
      data: result,
    };
  } catch (error) {
    console.error("Failed to approve community request:", error);

    return {
      success: false,
      message: "Unable to approve this request. Please try again.",
      data: null,
    };
  }
};

// Reject a pending membership request.
export const rejectCommunityRequest = async (
  publicId: string,
  applicantUserId: string,
) => {
  try {
    if (!isValidDatabaseUserId(applicantUserId)) {
      return {
        success: false,
        message: "Invalid applicant identifier.",
        data: null,
      };
    }

    const authResult = await authorizeCommunityRequestManager(
      publicId,
      "You do not have permission to reject membership requests.",
    );

    if (!authResult.ok) {
      return { success: false, message: authResult.message, data: null };
    }

    const result = await rejectCommunityRequestInDatabase(
      authResult.communityId,
      new Types.ObjectId(applicantUserId.trim()),
    );

    if (result.status !== "rejected") {
      const message =
        result.status === "not-found"
          ? "Community is no longer available."
          : "This membership request is no longer pending.";

      return { success: false, message, data: result };
    }

    revalidateCommunityRequestPaths(authResult.normalizedPublicId);

    return {
      success: true,
      message: "Membership request rejected successfully.",
      data: result,
    };
  } catch (error) {
    console.error("Failed to reject community request:", error);

    return {
      success: false,
      message: "Unable to reject this request. Please try again.",
      data: null,
    };
  }
};
