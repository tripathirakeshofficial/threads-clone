import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import type {
  FeedCursor,
  PaginatedFeedResult,
  ThreadRecord,
} from "@/database/actions/thread.actions";
import Bookmark from "@/database/models/bookmark.model";

const AUTHOR_SELECT = "name username image hideCounts isPrivate";

interface BookmarkThreadIdRow {
  threadId: Types.ObjectId;
}

interface PopulatedBookmarkRow {
  _id: Types.ObjectId;
  createdAt: Date;
  threadId: ThreadRecord | null;
}

// Create a bookmark without allowing duplicate user/thread combinations.
export async function createBookmark(
  userId: Types.ObjectId,
  threadId: Types.ObjectId,
) {
  await connectToDatabase();

  return Bookmark.updateOne(
    { userId, threadId },
    { $setOnInsert: { userId, threadId } },
    { upsert: true },
  );
}

// Remove an existing bookmark.
export async function deleteBookmark(
  userId: Types.ObjectId,
  threadId: Types.ObjectId,
) {
  await connectToDatabase();

  return Bookmark.deleteOne({ userId, threadId });
}

// Retrieve the threads bookmarked by a user from a supplied list.
export async function getBookmarkedThreadIds(
  userId: Types.ObjectId,
  threadIds: Types.ObjectId[],
): Promise<string[]> {
  await connectToDatabase();

  if (threadIds.length === 0) {
    return [];
  }

  const bookmarks = await Bookmark.find(
    { userId, threadId: { $in: threadIds } },
    { threadId: 1, _id: 0 },
  ).lean<BookmarkThreadIdRow[]>();

  return bookmarks.map((bookmark: BookmarkThreadIdRow) =>
    String(bookmark.threadId),
  );
}

// Retrieve a user's bookmarked threads using cursor-based pagination (newest saved first).
export async function getPaginatedBookmarkedThreads(
  userId: Types.ObjectId,
  options?: {
    limit?: number;
    cursor?: FeedCursor | null;
  },
): Promise<PaginatedFeedResult> {
  await connectToDatabase();

  const limit = Math.min(Math.max(options?.limit ?? 10, 1), 30);
  const filter: Record<string, unknown> = { userId };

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

  const rows = await Bookmark.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate({
      path: "threadId",
      populate: {
        path: "author",
        select: AUTHOR_SELECT,
      },
    })
    .lean<PopulatedBookmarkRow[]>();

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const lastRow = pageRows[pageRows.length - 1];

  const threads = pageRows
    .map((row: PopulatedBookmarkRow) => row.threadId)
    .filter((thread: ThreadRecord | null): thread is ThreadRecord =>
      Boolean(thread && thread.author),
    );

  const nextCursor: FeedCursor | null =
    hasMore && lastRow
      ? {
          createdAt: new Date(lastRow.createdAt).toISOString(),
          id: String(lastRow._id),
        }
      : null;

  return {
    threads,
    nextCursor,
    hasMore,
  };
}
