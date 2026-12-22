"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";
import { UTApi } from "uploadthing/server";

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
      message:
        validationResult.error.issues[0]?.message ||
        "Invalid thread information. Please check your text or images.",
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

    const { text, media, parentId } = validationResult.data;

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
      media,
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

// Delete a thread or reply only when it belongs to the authenticated user.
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
        message: "Thread or reply not found.",
      };
    }

    if (!thread.author || String(thread.author._id) !== String(user._id)) {
      return {
        success: false,
        message: "You can only delete your own threads and replies.",
      };
    }

    // Identify replies and retrieve their parent before deletion.
    const isReply = thread.parentId !== null;

    const parentThread = thread.parentId
      ? await getThreadById(thread.parentId.toString())
      : null;

    const result = await deleteThreadInDatabase(new Types.ObjectId(threadId));

    // Do not report success if the database deleted nothing.
    if (result.deletedCount === 0) {
      return {
        success: false,
        message: "Thread or reply not found or already deleted.",
      };
    }

    // Best-effort cleanup of associated UploadThing files after DB deletion succeeds.
    if (result.deletedMediaKeys.length > 0) {
      try {
        const utapi = new UTApi();
        await utapi.deleteFiles(result.deletedMediaKeys);
      } catch (cleanupError) {
        console.error(
          "Failed to delete thread media from UploadThing:",
          cleanupError,
        );
      }
    }

    // Refresh the feed and the relevant public detail page.
    revalidatePath("/");

    if (isReply) {
      if (parentThread?.author) {
        revalidatePath(
          `/@${parentThread.author.username}/thread/${parentThread.publicId}`,
        );
      }
    } else {
      revalidatePath(`/@${thread.author.username}/thread/${thread.publicId}`);
    }

    return {
      success: true,
      message: isReply
        ? "Reply deleted successfully."
        : "Thread deleted successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to delete this thread. Please try again.",
    };
  }
}
