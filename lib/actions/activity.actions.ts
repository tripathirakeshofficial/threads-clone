"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import connectToDatabase from "@/database";
import {
  getActivityFeed,
  getUnreadActivityCount,
  markActivityAsRead,
  markActivityItemAsRead,
  type ActivityFeedResult,
  type ActivityFilter,
} from "@/database/actions/activity.actions";
import { getActiveCommunityMembership } from "@/database/actions/community-membership.actions";
import {
  approveCommunityRequest,
  rejectCommunityRequest,
} from "@/database/actions/community-request.actions";
import { respondToFollowRequest } from "@/database/actions/follow.actions";
import Community from "@/database/models/community.model";
import User from "@/database/models/user.model";

const VALID_FILTERS: ReadonlySet<ActivityFilter> = new Set([
  "all",
  "follows",
  "likes",
  "replies",
  "mentions",
  "communities",
]);

interface CurrentDbUser {
  _id: Types.ObjectId;
  username: string;
}

const getAuthenticatedDbUser = async (): Promise<CurrentDbUser | null> => {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return null;
  }

  await connectToDatabase();

  return User.findOne({ clerkId })
    .select("_id username")
    .lean<CurrentDbUser | null>();
};

export async function fetchActivityFeedAction(
  params: {
    filter?: ActivityFilter;
    cursor?: string | null;
    limit?: number;
  } = {},
): Promise<
  { ok: true; data: ActivityFeedResult } | { ok: false; error: string }
> {
  const currentUser = await getAuthenticatedDbUser();
  if (!currentUser) {
    return { ok: false, error: "Unauthorized" };
  }

  const filter: ActivityFilter =
    params.filter && VALID_FILTERS.has(params.filter) ? params.filter : "all";

  const data = await getActivityFeed(currentUser._id, {
    filter,
    cursor: params.cursor ?? null,
    limit: params.limit ?? 20,
  });

  return { ok: true, data };
}

export async function fetchUnreadActivityCountAction(): Promise<
  { ok: true; count: number } | { ok: false; error: string }
> {
  const currentUser = await getAuthenticatedDbUser();
  if (!currentUser) {
    return { ok: false, error: "Unauthorized" };
  }

  const count = await getUnreadActivityCount(currentUser._id);
  return { ok: true, count };
}

export async function markActivityAsReadAction(): Promise<
  { ok: true; lastCheckedActivityAt: string } | { ok: false; error: string }
> {
  const currentUser = await getAuthenticatedDbUser();
  if (!currentUser) {
    return { ok: false, error: "Unauthorized" };
  }

  const updatedAt = await markActivityAsRead(currentUser._id);
  revalidatePath("/activity");
  revalidatePath("/", "layout");

  return { ok: true, lastCheckedActivityAt: updatedAt.toISOString() };
}

export async function markActivityItemAsReadAction(
  activityId: string,
): Promise<{ ok: true; unreadCount: number } | { ok: false; error: string }> {
  const currentUser = await getAuthenticatedDbUser();
  if (!currentUser) {
    return { ok: false, error: "Unauthorized" };
  }

  if (!activityId.trim()) {
    return { ok: false, error: "Invalid activity ID" };
  }

  const unreadCount = await markActivityItemAsRead(currentUser._id, activityId);
  revalidatePath("/activity");
  revalidatePath("/", "layout");

  return { ok: true, unreadCount };
}

export async function respondToActivityFollowRequestAction(
  requesterUserId: string,
  action: "approve" | "decline",
): Promise<{ ok: boolean; error?: string }> {
  const currentUser = await getAuthenticatedDbUser();
  if (!currentUser) {
    return { ok: false, error: "Unauthorized" };
  }

  if (!Types.ObjectId.isValid(requesterUserId)) {
    return { ok: false, error: "Invalid requester ID" };
  }

  const result = await respondToFollowRequest(
    String(currentUser._id),
    requesterUserId,
    action,
  );

  revalidatePath("/activity");
  revalidatePath(`/@${currentUser.username}`);
  revalidatePath("/conversations");

  return result;
}

export async function respondToActivityCommunityRequestAction(
  communityId: string,
  requesterUserId: string,
  action: "approve" | "decline",
): Promise<{ ok: boolean; status?: string; error?: string }> {
  const currentUser = await getAuthenticatedDbUser();
  if (!currentUser) {
    return { ok: false, error: "Unauthorized" };
  }

  if (
    !Types.ObjectId.isValid(communityId) ||
    !Types.ObjectId.isValid(requesterUserId)
  ) {
    return { ok: false, error: "Invalid community or user ID" };
  }

  await connectToDatabase();

  const commObjectId = new Types.ObjectId(communityId);
  const reqObjectId = new Types.ObjectId(requesterUserId);

  const community = await Community.findOne({
    _id: commObjectId,
    status: "active",
  })
    .select("_id publicId ownerId")
    .lean<{
      _id: Types.ObjectId;
      publicId: string;
      ownerId: Types.ObjectId;
    } | null>();

  if (!community) {
    return { ok: false, error: "Community not found" };
  }

  const isOwner = String(community.ownerId) === String(currentUser._id);
  const membership = isOwner
    ? null
    : await getActiveCommunityMembership(commObjectId, currentUser._id);

  const canReview =
    isOwner ||
    (membership !== null &&
      (membership.role === "admin" || membership.role === "moderator"));

  if (!canReview) {
    return { ok: false, error: "Forbidden" };
  }

  const result =
    action === "approve"
      ? await approveCommunityRequest(
          commObjectId,
          reqObjectId,
          currentUser._id,
          "member",
        )
      : await rejectCommunityRequest(commObjectId, reqObjectId);

  revalidatePath("/activity");
  revalidatePath(`/communities/${community.publicId}`);

  if (result.status === "approved" || result.status === "rejected") {
    return { ok: true, status: result.status };
  }

  return {
    ok: false,
    status: result.status,
    error: "Request no longer pending",
  };
}
