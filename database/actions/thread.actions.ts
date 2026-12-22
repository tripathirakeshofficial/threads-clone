import "server-only";

import { ClientSession, Types } from "mongoose";
import { randomBytes } from "node:crypto";

import connectToDatabase from "@/database";
import Like from "@/database/models/like.model";
import Thread, { type IThreadMedia } from "@/database/models/thread.model";

export {
  searchThreads,
  searchThreadsByRelevance,
  type PaginatedThreadSearchResult,
  type SearchThreadResult,
} from "./thread-search.actions";

const MAX_PUBLIC_ID_ATTEMPTS = 3;

export interface ThreadRecord {
  _id: Types.ObjectId;
  publicId: string;
  text: string;
  media?: IThreadMedia[];
  mentions?: string[];
  hashtags?: string[];
  createdAt: Date;
  updatedAt: Date;
  parentId: Types.ObjectId | null;
  communityId?: Types.ObjectId | null;
  author: {
    _id: Types.ObjectId;
    name: string;
    username: string;
    image: string;
  } | null;
}

export interface LatestReplyPreview {
  id: string;
  text: string;
  hasMedia: boolean;
  author: {
    name: string;
    username: string;
    image: string;
  };
}

export interface ReplySummary {
  replyCount: number;
  latestReply: LatestReplyPreview | null;
}

// Identify duplicate-key errors specifically affecting the public ID.
function isPublicIdDuplicateError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const mongoError = error as {
    code?: unknown;
    keyPattern?: Record<string, unknown>;
  };

  return (
    mongoError.code === 11000 && mongoError.keyPattern?.publicId !== undefined
  );
}

// Collect a top-level thread ID and all of its descendant reply IDs.
async function collectDescendantThreadIds(
  rootId: Types.ObjectId,
  session: ClientSession,
): Promise<Types.ObjectId[]> {
  const threadIds: Types.ObjectId[] = [rootId];
  const visitedIds = new Set<string>([rootId.toString()]);
  let parentIds = [rootId];

  while (parentIds.length > 0) {
    const descendants = await Thread.find({
      parentId: { $in: parentIds },
    })
      .select("_id")
      .session(session)
      .lean<{ _id: Types.ObjectId }[]>();

    const nextParentIds: Types.ObjectId[] = [];

    for (const descendant of descendants) {
      const descendantId = descendant._id.toString();

      if (visitedIds.has(descendantId)) {
        continue;
      }

      visitedIds.add(descendantId);
      threadIds.push(descendant._id);
      nextParentIds.push(descendant._id);
    }

    parentIds = nextParentIds;
  }

  return threadIds;
}

// Create a thread or reply using the authenticated user's MongoDB ID.
export async function createThread(data: {
  text: string;
  media?: IThreadMedia[];
  mentions?: string[];
  hashtags?: string[];
  authorId: Types.ObjectId;
  parentId?: Types.ObjectId | null;
  communityId?: Types.ObjectId | null;
}) {
  await connectToDatabase();

  // Retry only when a generated public ID conflicts with an existing record.
  for (let attempt = 1; ; attempt++) {
    try {
      return await Thread.create({
        publicId: randomBytes(12).toString("base64url"),
        text: data.text,
        media: data.media ?? [],
        mentions: data.mentions ?? [],
        hashtags: data.hashtags ?? [],
        author: data.authorId,
        parentId: data.parentId ?? null,
        communityId: data.communityId ?? null,
      });
    } catch (error) {
      if (
        !isPublicIdDuplicateError(error) ||
        attempt >= MAX_PUBLIC_ID_ATTEMPTS
      ) {
        throw error;
      }
    }
  }
}

// Retrieve global top-level threads with their author details.
export async function getFeedThreads(): Promise<ThreadRecord[]> {
  await connectToDatabase();

  return Thread.find({
    parentId: null,
    communityId: null,
  })
    .sort({ createdAt: -1 })
    .populate("author", "name username image")
    .lean<ThreadRecord[]>();
}

// Retrieve top-level threads belonging to a specific community, newest first.
export async function getCommunityThreads(
  communityId: Types.ObjectId,
): Promise<ThreadRecord[]> {
  await connectToDatabase();

  return Thread.find({
    communityId,
    parentId: null,
  })
    .sort({ createdAt: -1 })
    .populate("author", "name username image")
    .lean<ThreadRecord[]>();
}

// Retrieve a user's top-level threads, newest first.
export async function getUserThreads(
  authorId: Types.ObjectId,
): Promise<ThreadRecord[]> {
  await connectToDatabase();

  return Thread.find({
    author: authorId,
    parentId: null,
  })
    .sort({ createdAt: -1 })
    .populate("author", "name username image")
    .lean<ThreadRecord[]>();
}

// Count a user's top-level threads, excluding replies.
export async function getUserThreadCount(
  authorId: Types.ObjectId,
): Promise<number> {
  await connectToDatabase();

  return Thread.countDocuments({
    author: authorId,
    parentId: null,
  });
}

// Retrieve a thread using its internal MongoDB ID.
export async function getThreadById(
  threadId: string,
): Promise<ThreadRecord | null> {
  await connectToDatabase();

  return Thread.findById(threadId)
    .populate("author", "name username image")
    .lean<ThreadRecord | null>();
}

// Retrieve a top-level thread using its public ID and author's username.
export async function getThreadByPublicId(
  publicId: string,
  username: string,
): Promise<ThreadRecord | null> {
  await connectToDatabase();

  return Thread.findOne({
    publicId,
    parentId: null,
  })
    .populate({
      path: "author",
      match: { username },
      select: "name username image",
    })
    .lean<ThreadRecord | null>();
}

// Retrieve replies for a thread in chronological order.
export async function getThreadReplies(
  parentId: string,
): Promise<ThreadRecord[]> {
  await connectToDatabase();

  return Thread.find({ parentId })
    .sort({ createdAt: 1 })
    .populate("author", "name username image")
    .lean<ThreadRecord[]>();
}

// Batch-fetch reply counts and newest reply preview for a set of root thread IDs.
export async function getReplySummaries(
  parentIds: Types.ObjectId[],
): Promise<Record<string, ReplySummary>> {
  if (parentIds.length === 0) {
    return {};
  }

  await connectToDatabase();

  const grouped = await Thread.aggregate<{
    _id: Types.ObjectId;
    count: number;
    latestReplyId: Types.ObjectId;
  }>([
    { $match: { parentId: { $in: parentIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$parentId",
        count: { $sum: 1 },
        latestReplyId: { $first: "$_id" },
      },
    },
  ]);

  if (grouped.length === 0) {
    return {};
  }

  const latestReplyIds = grouped.map((item) => item.latestReplyId);

  const latestReplies = await Thread.find({
    _id: { $in: latestReplyIds },
  })
    .populate("author", "name username image")
    .lean<ThreadRecord[]>();

  const latestReplyMap = new Map(
    latestReplies.map((reply) => [String(reply._id), reply]),
  );

  const summaries: Record<string, ReplySummary> = {};

  for (const item of grouped) {
    const reply = latestReplyMap.get(String(item.latestReplyId));

    summaries[String(item._id)] = {
      replyCount: item.count,
      latestReply:
        reply && reply.author
          ? {
              id: String(reply._id),
              text: reply.text,
              hasMedia: Boolean(reply.media && reply.media.length > 0),
              author: {
                name: reply.author.name,
                username: reply.author.username,
                image: reply.author.image,
              },
            }
          : null,
    };
  }

  return summaries;
}

// Delete a thread and all its descendant replies, or delete one reply only.
// Remove associated likes and threads atomically in a MongoDB transaction.
export async function deleteThread(threadId: Types.ObjectId) {
  const mongoose = await connectToDatabase();
  const session = await mongoose.startSession();

  let deletedCount = 0;
  let deletedMediaKeys: string[] = [];

  try {
    await session.withTransaction(async () => {
      const target = await Thread.findById(threadId)
        .select("_id parentId")
        .session(session)
        .lean<{
          _id: Types.ObjectId;
          parentId: Types.ObjectId | null;
        } | null>();

      if (!target) {
        return;
      }

      // A reply is deleted on its own. A top-level thread includes
      // all descendants, including any nested replies.
      const threadIds =
        target.parentId === null
          ? await collectDescendantThreadIds(target._id, session)
          : [target._id];

      // Collect UploadThing file keys from all threads being deleted.
      const threadsWithMedia = await Thread.find({
        _id: { $in: threadIds },
        "media.0": { $exists: true },
      })
        .select("media.key")
        .session(session)
        .lean<{ media?: { key: string }[] }[]>();

      deletedMediaKeys = threadsWithMedia.flatMap((t) =>
        (t.media ?? []).map((item) => item.key).filter(Boolean),
      );

      await Like.deleteMany({ threadId: { $in: threadIds } }, { session });

      const result = await Thread.deleteMany(
        { _id: { $in: threadIds } },
        { session },
      );

      deletedCount = result.deletedCount;
    });

    return { deletedCount, deletedMediaKeys };
  } finally {
    await session.endSession();
  }
}
