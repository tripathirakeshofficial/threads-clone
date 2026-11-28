"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";

import {
  createThread as createThreadInDatabase,
  deleteThread as deleteThreadInDatabase,
  getThreadById,
} from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { ThreadValidation } from "@/lib/validations/thread";

// Create a thread or reply using the authenticated user's MongoDB ID.
export async function createThread(values: unknown) {
  const { userId } = await auth();

  if (!userId) {
    return {
      success: false,
      message: "Unauthorized. Please sign in again.",
    };
  }

  const validationResult = ThreadValidation.safeParse(values);

  if (!validationResult.success) {
    return {
      success: false,
      message: "Invalid thread information. Please check your text.",
    };
  }

  try {
    const user = await getUserByClerkId(userId);

    if (!user) {
      return {
        success: false,
        message: "User profile not found. Please complete onboarding.",
      };
    }

    const { text, parentId } = validationResult.data;

    if (parentId) {
      const parentThread = await getThreadById(parentId);

      if (!parentThread) {
        return {
          success: false,
          message: "The thread you're replying to no longer exists.",
        };
      }
    }

    await createThreadInDatabase({
      text,
      authorId: user._id,
      parentId: parentId ? new Types.ObjectId(parentId) : null,
    });

    revalidatePath("/");

    if (parentId) {
      revalidatePath(`/thread/${parentId}`);
    }

    return {
      success: true,
      message: parentId
        ? "Reply created successfully."
        : "Thread created successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to create your thread. Please try again.",
    };
  }
}

// Delete a thread only when it belongs to the authenticated user.
export async function deleteThread(threadId: unknown) {
  const { userId } = await auth();

  if (!userId) {
    return {
      success: false,
      message: "Unauthorized. Please sign in again.",
    };
  }

  if (typeof threadId !== "string" || !/^[a-f\d]{24}$/i.test(threadId)) {
    return {
      success: false,
      message: "Invalid thread ID.",
    };
  }

  try {
    const user = await getUserByClerkId(userId);

    if (!user) {
      return {
        success: false,
        message: "User profile not found.",
      };
    }

    const thread = await getThreadById(threadId);

    if (!thread) {
      return {
        success: false,
        message: "Thread not found.",
      };
    }

    if (!thread.author || String(thread.author._id) !== String(user._id)) {
      return {
        success: false,
        message: "You can only delete your own threads.",
      };
    }

    await deleteThreadInDatabase(new Types.ObjectId(threadId));

    revalidatePath("/");
    revalidatePath(`/thread/${threadId}`);

    return {
      success: true,
      message: "Thread deleted successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to delete this thread. Please try again.",
    };
  }
}
