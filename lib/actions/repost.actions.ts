"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import connectToDatabase from "@/database";
import { createRepost, deleteRepost } from "@/database/actions/repost.actions";
import { getThreadById } from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import Community from "@/database/models/community.model";

// Validate the thread, resolve the authenticated user, and optionally enforce repost eligibility.
async function getRepostContext(
  threadId: unknown,
  options: { enforceEligibility: boolean },
) {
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

  if (options.enforceEligibility) {
    if (thread.parentId !== null) {
      return {
        error: "Replies cannot be reposted yet.",
      };
    }

    if (thread.author?.isPrivate) {
      return {
        error: "Threads from private accounts cannot be reposted.",
      };
    }

    if (thread.communityId) {
      await connectToDatabase();

      const community = await Community.findById(thread.communityId)
        .select("visibility status")
        .lean<{ visibility?: string; status?: string } | null>();

      if (
        !community ||
        community.status !== "active" ||
        community.visibility === "private"
      ) {
        return {
          error: "Threads from private communities cannot be reposted.",
        };
      }
    }
  }

  return {
    userId: user._id,
    username: user.username,
    threadId: new Types.ObjectId(threadId),
    threadPublicId: thread.publicId,
    threadAuthorUsername: thread.author?.username ?? null,
  };
}

// Repost a public top-level thread.
export async function repostThread(threadId: unknown) {
  try {
    const context = await getRepostContext(threadId, {
      enforceEligibility: true,
    });

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    await createRepost(context.userId, context.threadId);

    revalidatePath("/");
    revalidatePath(`/@${context.username}`);
    if (context.threadAuthorUsername) {
      revalidatePath(
        `/@${context.threadAuthorUsername}/thread/${context.threadPublicId}`,
      );
    }

    return {
      success: true,
      message: "Thread reposted successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to repost this thread. Please try again.",
    };
  }
}

// Remove an existing repost from a thread.
export async function unrepostThread(threadId: unknown) {
  try {
    const context = await getRepostContext(threadId, {
      enforceEligibility: false,
    });

    if ("error" in context) {
      return { success: false, message: context.error };
    }

    await deleteRepost(context.userId, context.threadId);

    revalidatePath("/");
    revalidatePath(`/@${context.username}`);
    if (context.threadAuthorUsername) {
      revalidatePath(
        `/@${context.threadAuthorUsername}/thread/${context.threadPublicId}`,
      );
    }

    return {
      success: true,
      message: "Repost removed successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to remove this repost. Please try again.",
    };
  }
}
