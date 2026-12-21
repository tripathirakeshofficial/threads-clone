"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import { createLike, deleteLike } from "@/database/actions/like.actions";
import { getThreadById } from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

// Validate the thread and resolve the authenticated application user.
async function getLikeContext(threadId: unknown) {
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

// Like a thread or reply.
export async function likeThread(threadId: unknown) {
  try {
    const context = await getLikeContext(threadId);

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    await createLike(context.userId, context.threadId);

    revalidatePath("/");
    revalidatePath("/thread/[threadId]", "page");

    return {
      success: true,
      message: "Thread liked successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to like this thread. Please try again.",
    };
  }
}

// Remove a like from a thread or reply.
export async function unlikeThread(threadId: unknown) {
  try {
    const context = await getLikeContext(threadId);

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    await deleteLike(context.userId, context.threadId);

    revalidatePath("/");
    revalidatePath("/thread/[threadId]", "page");

    return {
      success: true,
      message: "Like removed successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to remove this like. Please try again.",
    };
  }
}
