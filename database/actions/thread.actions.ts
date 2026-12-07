import "server-only";

import { Types } from "mongoose";
import { randomBytes } from "node:crypto";

import connectToDatabase from "@/database";
import Like from "@/database/models/like.model";
import Thread from "@/database/models/thread.model";
import User from "@/database/models/user.model";

const MAX_PUBLIC_ID_ATTEMPTS = 3;

export interface ThreadRecord {
  _id: Types.ObjectId;
  publicId: string;
  text: string;
  createdAt: Date;
  updatedAt: Date;
  parentId: Types.ObjectId | null;
  author: {
    _id: Types.ObjectId;
    name: string;
    username: string;
    image: string;
  } | null;
}

interface SearchThreadResult {
  _id: Types.ObjectId;
  publicId: string;
  text: string;
  createdAt: Date;
  author: {
    _id: Types.ObjectId;
    name: string;
    username: string;
    image: string;
  } | null;
}

interface PaginatedThreadSearchResult {
  results: SearchThreadResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface RankedThreadSearchAggregateResult {
  results: SearchThreadResult[];
  total: { count: number }[];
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

// Escape special regex characters before using user input in a search.
const escapeSearchTerm = (searchTerm: string): string =>
  searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Create a thread or reply using the authenticated user's MongoDB ID.
export async function createThread(data: {
  text: string;
  authorId: Types.ObjectId;
  parentId?: Types.ObjectId | null;
}) {
  await connectToDatabase();

  // Retry only when a generated public ID conflicts with an existing record.
  for (let attempt = 1; ; attempt++) {
    try {
      return await Thread.create({
        publicId: randomBytes(12).toString("base64url"),
        text: data.text,
        author: data.authorId,
        parentId: data.parentId ?? null,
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

// Search top-level threads by content with newest-first pagination.
export async function searchThreads(
  searchTerm: string,
  page = 1,
  limit = 20,
): Promise<PaginatedThreadSearchResult> {
  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return { results: [], total: 0, page, limit, totalPages: 0 };
  }

  await connectToDatabase();

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  const filter = {
    parentId: null,
    text: { $regex: escapedSearchTerm, $options: "i" },
  };

  const [results, total] = await Promise.all([
    Thread.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .populate("author", "name username image")
      .select("publicId text createdAt author")
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<SearchThreadResult[]>(),
    Thread.countDocuments(filter),
  ]);

  return {
    results,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

// Search top-level threads by content using relevance-based pagination.
// This function is intended for the combined Top search results.
export async function searchThreadsByRelevance(
  searchTerm: string,
  page = 1,
  limit = 20,
): Promise<PaginatedThreadSearchResult> {
  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return { results: [], total: 0, page, limit, totalPages: 0 };
  }

  await connectToDatabase();

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  const filter = {
    parentId: null,
    text: { $regex: escapedSearchTerm, $options: "i" },
  };

  const [aggregateResult] =
    await Thread.aggregate<RankedThreadSearchAggregateResult>([
      { $match: filter },
      {
        $addFields: {
          _matchRank: {
            $cond: [
              {
                $regexMatch: {
                  input: "$text",
                  regex: `^${escapedSearchTerm}$`,
                  options: "i",
                },
              },
              0,
              {
                $cond: [
                  {
                    $regexMatch: {
                      input: "$text",
                      regex: `^${escapedSearchTerm}`,
                      options: "i",
                    },
                  },
                  1,
                  2,
                ],
              },
            ],
          },
          _matchPosition: {
            $let: {
              vars: {
                match: {
                  $regexFind: {
                    input: "$text",
                    regex: escapedSearchTerm,
                    options: "i",
                  },
                },
              },
              in: {
                $ifNull: ["$$match.idx", 2147483647],
              },
            },
          },
        },
      },
      {
        $lookup: {
          from: User.collection.name,
          localField: "author",
          foreignField: "_id",
          as: "author",
        },
      },
      { $unwind: "$author" },
      {
        $facet: {
          results: [
            {
              $sort: {
                _matchRank: 1,
                _matchPosition: 1,
                createdAt: -1,
                publicId: 1,
              },
            },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                _id: 1,
                publicId: 1,
                text: 1,
                createdAt: 1,
                author: {
                  _id: "$author._id",
                  name: "$author.name",
                  username: "$author.username",
                  image: "$author.image",
                },
              },
            },
          ],
          total: [{ $count: "count" }],
        },
      },
    ]);

  const results = aggregateResult?.results ?? [];
  const total = aggregateResult?.total[0]?.count ?? 0;

  return {
    results,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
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

// Delete a thread and all its descendant replies, or delete one reply only.
// Remove associated likes and threads atomically in a MongoDB transaction.
export async function deleteThread(threadId: Types.ObjectId) {
  const mongoose = await connectToDatabase();
  const session = await mongoose.startSession();

  let deletedCount = 0;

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

      const threadIds: Types.ObjectId[] = [target._id];

      // A reply is deleted on its own. A top-level thread includes
      // all descendants, including any nested replies.
      if (target.parentId === null) {
        const visitedIds = new Set<string>([target._id.toString()]);
        let parentIds = [target._id];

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
      }

      await Like.deleteMany({ threadId: { $in: threadIds } }, { session });

      const result = await Thread.deleteMany(
        { _id: { $in: threadIds } },
        { session },
      );

      deletedCount = result.deletedCount;
    });

    return { deletedCount };
  } finally {
    await session.endSession();
  }
}
