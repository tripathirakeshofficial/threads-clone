import "server-only";

import mongoose from "mongoose";

import connectToDatabase from "@/database";
import Conversation from "@/database/models/conversation.model";
import Follow, { type FollowStatus } from "@/database/models/follow.model";
import User from "@/database/models/user.model";

export interface FollowState {
  status: FollowStatus | "none";
  followersCount: number;
  followingCount: number;
  pendingRequestsCount: number;
}

export interface FollowUserSummary {
  _id: string;
  username: string;
  name: string;
  image: string;
  isPrivate: boolean;
}

export async function getFollowState(
  viewerUserId: string | null,
  targetUserId: string,
): Promise<FollowState> {
  await connectToDatabase();

  const isOwner = Boolean(viewerUserId && viewerUserId === targetUserId);

  const [followersCount, followingCount, existingEdge, pendingRequestsCount] =
    await Promise.all([
      Follow.countDocuments({ following: targetUserId, status: "active" }),
      Follow.countDocuments({ follower: targetUserId, status: "active" }),
      viewerUserId && !isOwner
        ? Follow.findOne({
            follower: viewerUserId,
            following: targetUserId,
          })
            .select("status")
            .lean<{ status: FollowStatus } | null>()
        : Promise.resolve(null),
      isOwner
        ? Follow.countDocuments({ following: targetUserId, status: "pending" })
        : Promise.resolve(0),
    ]);

  return {
    status: existingEdge ? existingEdge.status : "none",
    followersCount,
    followingCount,
    pendingRequestsCount,
  };
}

export async function getFollowStatuses(
  viewerUserId: string | null,
  targetUserIds: string[],
): Promise<Record<string, FollowStatus | "none">> {
  const uniqueTargets = Array.from(
    new Set(targetUserIds.filter((id) => Boolean(id) && id !== viewerUserId)),
  );

  if (!viewerUserId || uniqueTargets.length === 0) {
    return {};
  }

  await connectToDatabase();

  const edges = await Follow.find({
    follower: viewerUserId,
    following: { $in: uniqueTargets },
  })
    .select("following status")
    .lean<
      Array<{ following: mongoose.Types.ObjectId; status: FollowStatus }>
    >();

  const statusMap: Record<string, FollowStatus | "none"> = {};
  for (const id of uniqueTargets) {
    statusMap[id] = "none";
  }

  for (const edge of edges) {
    statusMap[String(edge.following)] = edge.status;
  }

  return statusMap;
}

export async function toggleFollow(
  followerUserId: string,
  targetUserId: string,
): Promise<{ status: FollowStatus | "none" }> {
  if (followerUserId === targetUserId) {
    throw new Error("You cannot follow yourself.");
  }

  await connectToDatabase();

  const existing = await Follow.findOne({
    follower: followerUserId,
    following: targetUserId,
  });

  if (existing) {
    await Follow.deleteOne({ _id: existing._id });
    return { status: "none" };
  }

  const targetUser = await User.findById(targetUserId)
    .select("isPrivate")
    .lean<{ isPrivate?: boolean } | null>();

  if (!targetUser) {
    throw new Error("Target user not found.");
  }

  const nextStatus: FollowStatus = targetUser.isPrivate ? "pending" : "active";

  await Follow.create({
    follower: new mongoose.Types.ObjectId(followerUserId),
    following: new mongoose.Types.ObjectId(targetUserId),
    status: nextStatus,
  });

  return { status: nextStatus };
}

export async function respondToFollowRequest(
  ownerUserId: string,
  requesterUserId: string,
  action: "approve" | "decline",
): Promise<{ ok: boolean }> {
  await connectToDatabase();

  if (action === "approve") {
    const updated = await Follow.findOneAndUpdate(
      {
        follower: requesterUserId,
        following: ownerUserId,
        status: "pending",
      },
      { $set: { status: "active" } },
      { new: true },
    );

    if (updated) {
      const directKey = [String(ownerUserId), String(requesterUserId)]
        .sort()
        .join("_");

      await Conversation.updateOne(
        {
          directKey,
          status: "pending",
          initiatedBy: new mongoose.Types.ObjectId(requesterUserId),
        },
        {
          $set: {
            status: "active",
            acceptedAt: new Date(),
          },
        },
      );
    }

    return { ok: Boolean(updated) };
  }

  const deleted = await Follow.deleteOne({
    follower: requesterUserId,
    following: ownerUserId,
    status: "pending",
  });
  return { ok: deleted.deletedCount > 0 };
}

export async function approveAllPendingRequests(
  ownerUserId: string,
): Promise<number> {
  await connectToDatabase();

  const result = await Follow.updateMany(
    { following: ownerUserId, status: "pending" },
    { $set: { status: "active" } },
  );

  return result.modifiedCount ?? 0;
}

export async function getFollowersList(
  targetUserId: string,
): Promise<FollowUserSummary[]> {
  await connectToDatabase();

  const rows = await Follow.find({
    following: targetUserId,
    status: "active",
  })
    .sort({ createdAt: -1 })
    .populate<{
      follower: {
        _id: mongoose.Types.ObjectId;
        username: string;
        name: string;
        image?: string;
        isPrivate?: boolean;
      };
    }>("follower", "_id username name image isPrivate")
    .lean();

  return rows
    .filter((row) => Boolean(row.follower))
    .map((row) => ({
      _id: String(row.follower._id),
      username: row.follower.username,
      name: row.follower.name,
      image: row.follower.image ?? "",
      isPrivate: Boolean(row.follower.isPrivate),
    }));
}

export async function getFollowingList(
  targetUserId: string,
): Promise<FollowUserSummary[]> {
  await connectToDatabase();

  const rows = await Follow.find({
    follower: targetUserId,
    status: "active",
  })
    .sort({ createdAt: -1 })
    .populate<{
      following: {
        _id: mongoose.Types.ObjectId;
        username: string;
        name: string;
        image?: string;
        isPrivate?: boolean;
      };
    }>("following", "_id username name image isPrivate")
    .lean();

  return rows
    .filter((row) => Boolean(row.following))
    .map((row) => ({
      _id: String(row.following._id),
      username: row.following.username,
      name: row.following.name,
      image: row.following.image ?? "",
      isPrivate: Boolean(row.following.isPrivate),
    }));
}

export async function getPendingFollowRequests(
  ownerUserId: string,
): Promise<FollowUserSummary[]> {
  await connectToDatabase();

  const rows = await Follow.find({
    following: ownerUserId,
    status: "pending",
  })
    .sort({ createdAt: -1 })
    .populate<{
      follower: {
        _id: mongoose.Types.ObjectId;
        username: string;
        name: string;
        image?: string;
        isPrivate?: boolean;
      };
    }>("follower", "_id username name image isPrivate")
    .lean();

  return rows
    .filter((row) => Boolean(row.follower))
    .map((row) => ({
      _id: String(row.follower._id),
      username: row.follower.username,
      name: row.follower.name,
      image: row.follower.image ?? "",
      isPrivate: Boolean(row.follower.isPrivate),
    }));
}

export async function updateUserPrivacy(
  userId: string,
  isPrivate: boolean,
): Promise<{ isPrivate: boolean; approvedCount: number }> {
  await connectToDatabase();

  await User.findByIdAndUpdate(userId, { $set: { isPrivate } });

  let approvedCount = 0;
  if (!isPrivate) {
    approvedCount = await approveAllPendingRequests(userId);
  }

  return { isPrivate, approvedCount };
}
