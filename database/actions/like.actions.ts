import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import Like from "@/database/models/like.model";

// Create a like without allowing duplicate user/thread combinations.
export async function createLike(
  userId: Types.ObjectId,
  threadId: Types.ObjectId,
) {
  await connectToDatabase();

  return Like.updateOne(
    { userId, threadId },
    { $setOnInsert: { userId, threadId } },
    { upsert: true },
  );
}

// Remove an existing like.
export async function deleteLike(
  userId: Types.ObjectId,
  threadId: Types.ObjectId,
) {
  await connectToDatabase();

  return Like.deleteOne({ userId, threadId });
}

// Retrieve like counts for multiple threads in one database query.
export async function getLikeCounts(threadIds: Types.ObjectId[]) {
  await connectToDatabase();

  if (threadIds.length === 0) {
    return {};
  }

  const results = await Like.aggregate([
    { $match: { threadId: { $in: threadIds } } },
    { $group: { _id: "$threadId", count: { $sum: 1 } } },
  ]);

  return Object.fromEntries(
    results.map((result) => [String(result._id), result.count]),
  ) as Record<string, number>;
}

// Retrieve the threads liked by a user from a supplied list.
export async function getLikedThreadIds(
  userId: Types.ObjectId,
  threadIds: Types.ObjectId[],
) {
  await connectToDatabase();

  if (threadIds.length === 0) {
    return [];
  }

  const likes = await Like.find(
    { userId, threadId: { $in: threadIds } },
    { threadId: 1, _id: 0 },
  ).lean();

  return likes.map((like) => String(like.threadId));
}
