"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import {
  createBookmark,
  deleteBookmark,
  getPaginatedBookmarkedThreads,
} from "@/database/actions/bookmark.actions";
import {
  getThreadById,
  type FeedCursor,
} from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { buildThreadCardData } from "@/lib/utils/thread.utils";

// Validate the thread and resolve the authenticated application user.
async function getBookmarkContext(threadId: unknown) {
  const { userId } = await auth();

  if (!userId) {
    return {
      error: "Unauthorized. Please sign in again.",
    };
  }

  if (typeof threadId !== "string" || !/^[a-f\d]{24}$/i.test(threadId)) {
    return {
      error: "Invalid thread ID.",
    };
  }

  const [user, thread] = await Promise.all([
    getUserByClerkId(userId),
    getThreadById(threadId),
  ]);

  if (!user) {
    return {
      error: "User profile not found. Please complete onboarding.",
    };
  }

  if (!thread) {
    return {
      error: "Thread not found.",
    };
  }

  return {
    userId: user._id,
    threadId: new Types.ObjectId(threadId),
  };
}

// Save (bookmark) a thread or reply.
export async function bookmarkThread(threadId: unknown) {
  try {
    const context = await getBookmarkContext(threadId);

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    await createBookmark(context.userId, context.threadId);

    revalidatePath("/");
    revalidatePath("/saved");
    revalidatePath("/[username]/thread/[publicId]", "page");

    return {
      success: true,
      message: "Thread saved.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to save this thread. Please try again.",
    };
  }
}

// Remove a bookmark from a thread or reply.
export async function unbookmarkThread(threadId: unknown) {
  try {
    const context = await getBookmarkContext(threadId);

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    await deleteBookmark(context.userId, context.threadId);

    revalidatePath("/");
    revalidatePath("/saved");
    revalidatePath("/[username]/thread/[publicId]", "page");

    return {
      success: true,
      message: "Removed from saved.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to remove this thread from saved. Please try again.",
    };
  }
}

// Fetch the next page of saved threads for infinite scrolling on /saved.
export async function fetchMoreBookmarkedThreads(
  cursor: FeedCursor,
  limit = 10,
) {
  const { userId } = await auth();

  if (!userId) {
    return {
      success: false as const,
      threads: [],
      nextCursor: null,
      hasMore: false,
    };
  }

  try {
    const user = await getUserByClerkId(userId);

    if (!user) {
      return {
        success: false as const,
        threads: [],
        nextCursor: null,
        hasMore: false,
      };
    }

    const { threads, nextCursor, hasMore } =
      await getPaginatedBookmarkedThreads(user._id, { limit, cursor });

    const savedThreads = await buildThreadCardData(threads, user._id);

    return {
      success: true as const,
      threads: savedThreads,
      nextCursor,
      hasMore,
    };
  } catch {
    return {
      success: false as const,
      threads: [],
      nextCursor: null,
      hasMore: false,
    };
  }
}
