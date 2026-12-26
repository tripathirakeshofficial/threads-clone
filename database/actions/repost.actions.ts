import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import Repost from "@/database/models/repost.model";
import Thread from "@/database/models/thread.model";

// Create a repost without allowing duplicate user/thread combinations.
export async function createRepost(
  userId: Types.ObjectId,
  threadId: Types.ObjectId,
) {
  await connectToDatabase();

  return Repost.updateOne(
    { userId, threadId },
    { $setOnInsert: { userId, threadId } },
    { upsert: true },
  );
}

// Remove an existing repost.
export async function deleteRepost(
  userId: Types.ObjectId,
  threadId: Types.ObjectId,
) {
  await connectToDatabase();

  return Repost.deleteOne({ userId, threadId });
}

// Retrieve repost counts for multiple threads in one database query.
export async function getRepostCounts(threadIds: Types.ObjectId[]) {
  await connectToDatabase();

  if (threadIds.length === 0) {
    return {};
  }

  const results = await Repost.aggregate([
    { $match: { threadId: { $in: threadIds } } },
    { $group: { _id: "$threadId", count: { $sum: 1 } } },
  ]);

  return Object.fromEntries(
    results.map((result) => [String(result._id), result.count]),
  ) as Record<string, number>;
}

// Retrieve quote counts for multiple threads in one database query.
export async function getQuoteCounts(threadIds: Types.ObjectId[]) {
  await connectToDatabase();

  if (threadIds.length === 0) {
    return {};
  }

  const results = await Thread.aggregate([
    { $match: { quotedThreadId: { $in: threadIds }, parentId: null } },
    { $group: { _id: "$quotedThreadId", count: { $sum: 1 } } },
  ]);

  return Object.fromEntries(
    results.map((result) => [String(result._id), result.count]),
  ) as Record<string, number>;
}

// Retrieve the threads reposted by a user from a supplied list.
export async function getRepostedThreadIds(
  userId: Types.ObjectId,
  threadIds: Types.ObjectId[],
) {
  await connectToDatabase();

  if (threadIds.length === 0) {
    return [];
  }

  const reposts = await Repost.find(
    { userId, threadId: { $in: threadIds } },
    { threadId: 1, _id: 0 },
  ).lean();

  return reposts.map((repost) => String(repost.threadId));
}

// Retrieve paginated repost records for a user's Reposts tab.
export async function getUserRepostRecords(
  userId: Types.ObjectId,
  pageNumber = 1,
  pageSize = 20,
) {
  await connectToDatabase();

  const safePage = Math.max(1, pageNumber);
  const safeSize = Math.max(1, Math.min(pageSize, 50));
  const skip = (safePage - 1) * safeSize;

  const docs = await Repost.find(
    { userId },
    { threadId: 1, createdAt: 1, _id: 0 },
  )
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(safeSize + 1)
    .lean<Array<{ threadId: Types.ObjectId; createdAt: Date }>>();

  const isNext = docs.length > safeSize;
  const items = isNext ? docs.slice(0, safeSize) : docs;

  return { items, isNext };
}
