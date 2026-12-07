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

// Retrieve pending membership requests for the Community Owner or an active Admin.
export const fetchPendingCommunityRequests = async (
  publicId: string,
  page = 1,
  limit = 20,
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
        message: "Invalid pagination values.",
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

    const hasPermission = await canManageCommunityRequests(
      communityRecord,
      user._id,
    );

    if (!hasPermission) {
      return {
        success: false,
        message: "You do not have permission to view membership requests.",
        data: null,
      };
    }

    const result = await getPendingCommunityRequests(
      communityRecord._id,
      page,
      limit,
    );

    return {
      success: true,
      message: "Membership requests retrieved successfully.",
      data: result,
    };
  } catch {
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
    if (!isValidCommunityId(publicId)) {
      return {
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      };
    }

    if (!isValidDatabaseUserId(applicantUserId)) {
      return {
        success: false,
        message: "Invalid applicant identifier.",
        data: null,
      };
    }

    const reviewer = await getAuthenticatedDatabaseUser();

    if (!reviewer) {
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

    const hasPermission = await canManageCommunityRequests(
      communityRecord,
      reviewer._id,
    );

    if (!hasPermission) {
      return {
        success: false,
        message: "You do not have permission to approve membership requests.",
        data: null,
      };
    }

    const result = await approveCommunityRequestInDatabase(
      communityRecord._id,
      new Types.ObjectId(applicantUserId),
      reviewer._id,
    );

    if (result.status !== "approved") {
      const message =
        result.status === "not-found"
          ? "Community is no longer available."
          : "This membership request is no longer pending.";

      return {
        success: false,
        message,
        data: result,
      };
    }

    revalidatePath("/communities");
    revalidatePath(`/communities/${publicId.trim()}`);
    revalidatePath(`/communities/${publicId.trim()}/requests`);

    return {
      success: true,
      message: "Membership request approved successfully.",
      data: result,
    };
  } catch {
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
    if (!isValidCommunityId(publicId)) {
      return {
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      };
    }

    if (!isValidDatabaseUserId(applicantUserId)) {
      return {
        success: false,
        message: "Invalid applicant identifier.",
        data: null,
      };
    }

    const reviewer = await getAuthenticatedDatabaseUser();

    if (!reviewer) {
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

    const hasPermission = await canManageCommunityRequests(
      communityRecord,
      reviewer._id,
    );

    if (!hasPermission) {
      return {
        success: false,
        message: "You do not have permission to reject membership requests.",
        data: null,
      };
    }

    const result = await rejectCommunityRequestInDatabase(
      communityRecord._id,
      new Types.ObjectId(applicantUserId),
    );

    if (result.status !== "rejected") {
      const message =
        result.status === "not-found"
          ? "Community is no longer available."
          : "This membership request is no longer pending.";

      return {
        success: false,
        message,
        data: result,
      };
    }

    revalidatePath("/communities");
    revalidatePath(`/communities/${publicId.trim()}`);
    revalidatePath(`/communities/${publicId.trim()}/requests`);

    return {
      success: true,
      message: "Membership request rejected successfully.",
      data: result,
    };
  } catch {
    return {
      success: false,
      message: "Unable to reject this request. Please try again.",
      data: null,
    };
  }
};
