import "server-only";

import { ClientSession, Types } from "mongoose";
import { randomBytes } from "node:crypto";

import connectToDatabase from "@/database";
import Bookmark from "@/database/models/bookmark.model";
import Like from "@/database/models/like.model";
import Repost from "@/database/models/repost.model";
import Thread, { type IThreadMedia } from "@/database/models/thread.model";
import type { ReplyAudienceOption } from "@/database/models/user.model";

export {
  searchThreads,
  searchThreadsByRelevance,
  type PaginatedThreadSearchResult,
  type SearchThreadResult,
} from "./thread-search.actions";

const MAX_PUBLIC_ID_ATTEMPTS = 3;
const AUTHOR_SELECT = "name username image hideCounts isPrivate";

export interface ThreadRecord {
  _id: Types.ObjectId;
  publicId: string;
  text: string;
  media?: IThreadMedia[];
  mentions?: string[];
  hashtags?: string[];
  replyAudience?: ReplyAudienceOption;
  createdAt: Date;
  updatedAt: Date;
  parentId: Types.ObjectId | null;
  quotedThreadId?: Types.ObjectId | null;
  communityId?: Types.ObjectId | null;
  author: {
    _id: Types.ObjectId;
    name: string;
    username: string;
    image: string;
    hideCounts?: boolean;
    isPrivate?: boolean;
  } | null;
}

export interface ThreadAncestor {
  id: string;
  publicId: string;
  text: string;
  hasMedia: boolean;
  isMissing: boolean;
  author: {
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

export interface FeedCursor {
  createdAt: string;
  id: string;
}

export interface PaginatedFeedResult {
  threads: ThreadRecord[];
  nextCursor: FeedCursor | null;
  hasMore: boolean;
}

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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

// Collect a thread ID and all of its descendant reply IDs.
async function collectDescendantThreadIds(
  rootId: Types.ObjectId,
  session?: ClientSession,
): Promise<Types.ObjectId[]> {
  const threadIds: Types.ObjectId[] = [rootId];
  const visitedIds = new Set<string>([rootId.toString()]);
  let parentIds = [rootId];

  while (parentIds.length > 0) {
    const query = Thread.find({
      parentId: { $in: parentIds },
    }).select("_id");

    if (session) {
      query.session(session);
    }

    const descendants = await query.lean<{ _id: Types.ObjectId }[]>();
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
  quotedThreadId?: Types.ObjectId | null;
  communityId?: Types.ObjectId | null;
  replyAudience?: ReplyAudienceOption;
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
        quotedThreadId: data.quotedThreadId ?? null,
        communityId: data.communityId ?? null,
        replyAudience: data.replyAudience ?? "everyone",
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
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord[]>();
}

// Retrieve global top-level threads using cursor-based pagination.
export async function getPaginatedFeedThreads(options?: {
  limit?: number;
  cursor?: FeedCursor | null;
  excludeAuthorId?: Types.ObjectId | null;
  authorIds?: Types.ObjectId[] | null;
  hiddenWords?: string[] | null;
}): Promise<PaginatedFeedResult> {
  await connectToDatabase();

  if (options?.authorIds && options.authorIds.length === 0) {
    return { threads: [], nextCursor: null, hasMore: false };
  }

  const limit = Math.min(Math.max(options?.limit ?? 10, 1), 30);
  const andConditions: Record<string, unknown>[] = [
    { parentId: null, communityId: null },
  ];

  if (options?.authorIds && options.authorIds.length > 0) {
    andConditions.push({ author: { $in: options.authorIds } });
  } else if (options?.excludeAuthorId) {
    andConditions.push({ author: { $ne: options.excludeAuthorId } });
  }

  const normalizedHiddenWords = Array.from(
    new Set(
      (options?.hiddenWords ?? [])
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  if (normalizedHiddenWords.length > 0) {
    const patterns = normalizedHiddenWords.map(
      (w) => new RegExp(escapeRegex(w), "i"),
    );
    andConditions.push({ text: { $not: { $in: patterns } } });
  }

  if (options?.cursor) {
    const cursorDate = new Date(options.cursor.createdAt);
    const isValidDate = !Number.isNaN(cursorDate.getTime());
    const isValidId = Types.ObjectId.isValid(options.cursor.id);

    if (isValidDate && isValidId) {
      const cursorObjectId = new Types.ObjectId(options.cursor.id);
      andConditions.push({
        $or: [
          { createdAt: { $lt: cursorDate } },
          { createdAt: cursorDate, _id: { $lt: cursorObjectId } },
        ],
      });
    }
  }

  const filter =
    andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

  const rows = await Thread.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord[]>();

  const hasMore = rows.length > limit;
  const threads = hasMore ? rows.slice(0, limit) : rows;
  const lastThread = threads[threads.length - 1];

  const nextCursor: FeedCursor | null =
    hasMore && lastThread
      ? {
          createdAt: new Date(lastThread.createdAt).toISOString(),
          id: String(lastThread._id),
        }
      : null;

  return {
    threads,
    nextCursor,
    hasMore,
  };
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
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord[]>();
}

// Retrieve top-level community threads using cursor-based pagination.
export async function getPaginatedCommunityThreads(
  communityId: Types.ObjectId,
  options?: {
    limit?: number;
    cursor?: FeedCursor | null;
  },
): Promise<PaginatedFeedResult> {
  await connectToDatabase();

  const limit = Math.min(Math.max(options?.limit ?? 10, 1), 30);
  const filter: Record<string, unknown> = {
    communityId,
    parentId: null,
  };

  if (options?.cursor) {
    const cursorDate = new Date(options.cursor.createdAt);
    const isValidDate = !Number.isNaN(cursorDate.getTime());
    const isValidId = Types.ObjectId.isValid(options.cursor.id);

    if (isValidDate && isValidId) {
      const cursorObjectId = new Types.ObjectId(options.cursor.id);
      filter.$or = [
        { createdAt: { $lt: cursorDate } },
        { createdAt: cursorDate, _id: { $lt: cursorObjectId } },
      ];
    }
  }

  const rows = await Thread.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord[]>();

  const hasMore = rows.length > limit;
  const threads = hasMore ? rows.slice(0, limit) : rows;
  const lastThread = threads[threads.length - 1];

  const nextCursor: FeedCursor | null =
    hasMore && lastThread
      ? {
          createdAt: new Date(lastThread.createdAt).toISOString(),
          id: String(lastThread._id),
        }
      : null;

  return {
    threads,
    nextCursor,
    hasMore,
  };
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
    .populate("author", AUTHOR_SELECT)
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
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord | null>();
}

// Batch-retrieve threads by their MongoDB IDs (used for quoted previews and repost feeds).
export async function getThreadsByIds(
  threadIds: Types.ObjectId[],
): Promise<ThreadRecord[]> {
  if (threadIds.length === 0) {
    return [];
  }

  await connectToDatabase();

  return Thread.find({
    _id: { $in: threadIds },
    parentId: null,
  })
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord[]>();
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
      select: AUTHOR_SELECT,
    })
    .lean<ThreadRecord | null>();
}

// Retrieve any thread or nested reply using its public ID and author's username.
export async function getThreadByPublicIdAnyDepth(
  publicId: string,
  username: string,
): Promise<ThreadRecord | null> {
  await connectToDatabase();

  return Thread.findOne({ publicId })
    .populate({
      path: "author",
      match: { username },
      select: AUTHOR_SELECT,
    })
    .lean<ThreadRecord | null>();
}

// Walk parentId links from root to immediate parent for breadcrumb navigation.
export async function getThreadAncestors(
  parentId: Types.ObjectId | null,
  maxDepth = 10,
): Promise<ThreadAncestor[]> {
  if (!parentId) {
    return [];
  }

  await connectToDatabase();

  const ancestorsReversed: ThreadAncestor[] = [];
  const visitedIds = new Set<string>();
  let currentId: Types.ObjectId | null = parentId;

  while (currentId && ancestorsReversed.length < maxDepth) {
    const idKey = currentId.toString();

    if (visitedIds.has(idKey)) {
      break;
    }

    visitedIds.add(idKey);

    const node: ThreadRecord | null = await Thread.findById(currentId)
      .select("publicId text media parentId author")
      .populate("author", "name username image")
      .lean<ThreadRecord | null>();

    if (!node || !node.author) {
      ancestorsReversed.push({
        id: idKey,
        publicId: "",
        text: "",
        hasMedia: false,
        isMissing: true,
        author: null,
      });
      break;
    }

    ancestorsReversed.push({
      id: String(node._id),
      publicId: node.publicId,
      text: node.text,
      hasMedia: Boolean(node.media && node.media.length > 0),
      isMissing: false,
      author: {
        name: node.author.name,
        username: node.author.username,
        image: node.author.image,
      },
    });

    currentId = node.parentId ?? null;
  }

  return ancestorsReversed.reverse();
}

// Retrieve direct replies for a thread, newest first.
export async function getThreadReplies(
  parentId: string,
): Promise<ThreadRecord[]> {
  if (!Types.ObjectId.isValid(parentId)) {
    return [];
  }

  await connectToDatabase();

  return Thread.find({ parentId: new Types.ObjectId(parentId) })
    .sort({ createdAt: -1 })
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord[]>();
}

// Batch-retrieve direct replies for multiple parent IDs, grouped by parent ID (newest first).
export async function getThreadRepliesByParentIds(
  parentIds: Types.ObjectId[],
): Promise<Record<string, ThreadRecord[]>> {
  if (parentIds.length === 0) {
    return {};
  }

  await connectToDatabase();

  const uniqueParentIds = Array.from(
    new Map(parentIds.map((id) => [String(id), id])).values(),
  );

  const replies = await Thread.find({
    parentId: { $in: uniqueParentIds },
  })
    .sort({ createdAt: -1 })
    .populate("author", AUTHOR_SELECT)
    .lean<ThreadRecord[]>();

  const grouped: Record<string, ThreadRecord[]> = {};

  for (const parentId of uniqueParentIds) {
    grouped[String(parentId)] = [];
  }

  for (const reply of replies) {
    if (!reply.parentId) {
      continue;
    }

    const key = String(reply.parentId);
    grouped[key] ??= [];
    grouped[key].push(reply);
  }

  return grouped;
}

// Batch-fetch descendant counts and newest reply preview for a set of thread IDs.
export async function getReplySummaries(
  parentIds: Types.ObjectId[],
): Promise<Record<string, ReplySummary>> {
  if (parentIds.length === 0) {
    return {};
  }

  await connectToDatabase();

  const uniqueParentIds = Array.from(
    new Map(parentIds.map((id) => [String(id), id])).values(),
  );

  // Direct replies for latest-reply preview lookup.
  const directGrouped = await Thread.aggregate<{
    _id: Types.ObjectId;
    latestReplyId: Types.ObjectId;
  }>([
    { $match: { parentId: { $in: uniqueParentIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$parentId",
        latestReplyId: { $first: "$_id" },
      },
    },
  ]);

  const latestReplyMap = new Map<string, ThreadRecord>();

  if (directGrouped.length > 0) {
    const latestReplyIds = directGrouped.map((item) => item.latestReplyId);
    const latestReplies = await Thread.find({
      _id: { $in: latestReplyIds },
    })
      .populate("author", "name username image")
      .lean<ThreadRecord[]>();

    for (const reply of latestReplies) {
      latestReplyMap.set(String(reply._id), reply);
    }
  }

  const latestByParent = new Map<string, Types.ObjectId>(
    directGrouped.map((item) => [String(item._id), item.latestReplyId]),
  );

  // Count all descendants (direct + nested) per requested root/node ID.
  const summaries: Record<string, ReplySummary> = {};

  for (const parentId of uniqueParentIds) {
    const key = String(parentId);
    const subtreeIds = await collectDescendantThreadIds(parentId);
    const descendantIds = subtreeIds.slice(1);
    const latestId = latestByParent.get(key);
    const latestReply = latestId ? latestReplyMap.get(String(latestId)) : null;

    summaries[key] = {
      replyCount: descendantIds.length,
      latestReply:
        latestReply && latestReply.author
          ? {
              id: String(latestReply._id),
              text: latestReply.text,
              hasMedia: Boolean(
                latestReply.media && latestReply.media.length > 0,
              ),
              author: {
                name: latestReply.author.name,
                username: latestReply.author.username,
                image: latestReply.author.image,
              },
            }
          : null,
    };
  }

  return summaries;
}

// Delete a thread or reply and all of its descendant replies.
// Remove associated bookmarks, likes, reposts, and threads atomically in a MongoDB transaction.
export async function deleteThread(threadId: Types.ObjectId) {
  const mongoose = await connectToDatabase();
  const session = await mongoose.startSession();

  let deletedCount = 0;
  let deletedMediaKeys: string[] = [];

  try {
    await session.withTransaction(async () => {
      const target = await Thread.findById(threadId)
        .select("_id")
        .session(session)
        .lean<{ _id: Types.ObjectId } | null>();

      if (!target) {
        return;
      }

      const threadIds = await collectDescendantThreadIds(target._id, session);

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

      await Promise.all([
        Bookmark.deleteMany({ threadId: { $in: threadIds } }, { session }),
        Like.deleteMany({ threadId: { $in: threadIds } }, { session }),
        Repost.deleteMany({ threadId: { $in: threadIds } }, { session }),
      ]);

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
