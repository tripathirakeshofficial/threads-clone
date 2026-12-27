"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import {
  respondToFollowRequest,
  toggleFollow,
  updateUserPrivacy,
} from "@/database/actions/follow.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

function isValidObjectId(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value);
}

// Resolve the currently authenticated application user.
async function getAuthenticatedUser() {
  const { userId } = await auth();

  if (!userId) {
    return {
      error: "Unauthorized. Please sign in again.",
    };
  }

  const user = await getUserByClerkId(userId);

  if (!user) {
    return {
      error: "User profile not found. Please complete onboarding.",
    };
  }

  return { user };
}

// Follow, unfollow, or cancel a pending follow request for a target user.
export async function toggleFollowAction(targetUserId: unknown) {
  try {
    const context = await getAuthenticatedUser();

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    if (!isValidObjectId(targetUserId)) {
      return { success: false, message: "Invalid user ID." };
    }

    const viewerId = String(context.user._id);

    if (viewerId === targetUserId) {
      return { success: false, message: "You cannot follow yourself." };
    }

    const result = await toggleFollow(viewerId, targetUserId);

    revalidatePath("/");
    revalidatePath("/[username]", "page");

    const message =
      result.status === "active"
        ? "Followed successfully."
        : result.status === "pending"
          ? "Follow request sent."
          : "Unfollowed successfully.";

    return {
      success: true,
      status: result.status,
      message,
    };
  } catch {
    return {
      success: false,
      message: "Unable to update follow status. Please try again.",
    };
  }
}

// Approve or decline a pending follow request for the signed-in user.
export async function respondToFollowRequestAction(
  requesterUserId: unknown,
  action: unknown,
) {
  try {
    const context = await getAuthenticatedUser();

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    if (!isValidObjectId(requesterUserId)) {
      return { success: false, message: "Invalid requester ID." };
    }

    if (action !== "approve" && action !== "decline") {
      return { success: false, message: "Invalid follow request action." };
    }

    const ownerId = String(context.user._id);
    const result = await respondToFollowRequest(
      ownerId,
      requesterUserId,
      action,
    );

    if (!result.ok) {
      return {
        success: false,
        message: "Follow request not found or already handled.",
      };
    }

    revalidatePath("/");
    revalidatePath("/[username]", "page");
    revalidatePath("/settings");
    revalidatePath("/conversations");

    return {
      success: true,
      message:
        action === "approve"
          ? "Follow request approved."
          : "Follow request declined.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to respond to follow request. Please try again.",
    };
  }
}

// Toggle the signed-in user's private account setting.
export async function updateAccountPrivacyAction(isPrivate: unknown) {
  try {
    const context = await getAuthenticatedUser();

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    if (typeof isPrivate !== "boolean") {
      return { success: false, message: "Invalid privacy setting." };
    }

    const userId = String(context.user._id);
    const result = await updateUserPrivacy(userId, isPrivate);

    revalidatePath("/");
    revalidatePath("/[username]", "page");
    revalidatePath("/settings");

    const message = result.isPrivate
      ? "Your account is now private."
      : result.approvedCount > 0
        ? `Your account is now public and ${result.approvedCount} pending request(s) were approved.`
        : "Your account is now public.";

    return {
      success: true,
      isPrivate: result.isPrivate,
      approvedCount: result.approvedCount,
      message,
    };
  } catch {
    return {
      success: false,
      message: "Unable to update privacy settings. Please try again.",
    };
  }
}
