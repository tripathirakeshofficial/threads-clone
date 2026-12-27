"use server";

import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { revalidatePath } from "next/cache";
import { UTApi } from "uploadthing/server";

import { getCommunityMembership } from "@/database/actions/community-membership.actions";
import { getCommunityById } from "@/database/actions/community.actions";
import {
  canUserReplyToThread,
  filterAllowedMentions,
} from "@/database/actions/settings.actions";
import {
  createThread as createThreadInDatabase,
  deleteThread as deleteThreadInDatabase,
  getPaginatedCommunityThreads,
  getPaginatedFeedThreads,
  getThreadAncestors,
  getThreadById,
  type FeedCursor,
  type ThreadAncestor,
} from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import {
  extractHashtags,
  extractMentions,
} from "@/lib/utils/thread-text.utils";
import { buildThreadCardData } from "@/lib/utils/thread.utils";
import { ThreadValidation } from "@/lib/validations/thread";

const revalidateAncestorThreadPaths = (ancestors: ThreadAncestor[]) => {
  const seen = new Set<string>();

  for (const ancestor of ancestors) {
    if (ancestor.isMissing || !ancestor.author || !ancestor.publicId) {
      continue;
    }

    const path = `/@${ancestor.author.username}/thread/${ancestor.publicId}`;
    if (seen.has(path)) {
      continue;
    }

    seen.add(path);
    revalidatePath(path);
  }
};

// Create a thread, quote, or reply using the authenticated user's MongoDB ID.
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

    const { text, media, parentId, quotedThreadId, communityId } =
      validationResult.data;

    let effectiveCommunityId: Types.ObjectId | null = communityId
      ? new Types.ObjectId(communityId)
      : null;

    let parentThreadMeta: {
      publicId: string;
      authorUsername: string | null;
      ancestors: ThreadAncestor[];
    } | null = null;

    let quotedThreadMeta: {
      publicId: string;
      authorUsername: string | null;
    } | null = null;

    if (parentId) {
      const parentThread = await getThreadById(parentId);

      if (!parentThread) {
        return {
          success: false,
          message: "The thread you're replying to no longer exists.",
        };
      }

      const replyPermission = await canUserReplyToThread({
        viewerId: user._id,
        viewerUsername: user.username,
        threadAuthorId: parentThread.author?._id ?? null,
        threadAuthorUsername: parentThread.author?.username ?? null,
        replyAudience: parentThread.replyAudience,
        mentions: parentThread.mentions,
      });

      if (!replyPermission.allowed) {
        return {
          success: false,
          message:
            replyPermission.reason ??
            "You are not allowed to reply to this thread.",
        };
      }

      const ancestors = await getThreadAncestors(parentThread.parentId ?? null);

      parentThreadMeta = {
        publicId: parentThread.publicId,
        authorUsername: parentThread.author?.username ?? null,
        ancestors,
      };

      // Replies always inherit their parent thread's community.
      effectiveCommunityId = parentThread.communityId ?? null;
    }

    if (quotedThreadId) {
      const quotedThread = await getThreadById(quotedThreadId);

      if (!quotedThread) {
        return {
          success: false,
          message: "The thread you're quoting no longer exists.",
        };
      }

      if (quotedThread.parentId !== null) {
        return {
          success: false,
          message: "Replies cannot be quoted yet.",
        };
      }

      if (quotedThread.author?.isPrivate) {
        return {
          success: false,
          message: "Threads from private accounts cannot be quoted.",
        };
      }

      if (quotedThread.communityId) {
        const quotedCommunity = await getCommunityById(
          quotedThread.communityId,
        );

        if (!quotedCommunity || quotedCommunity.visibility === "private") {
          return {
            success: false,
            message: "Threads from private communities cannot be quoted.",
          };
        }
      }

      quotedThreadMeta = {
        publicId: quotedThread.publicId,
        authorUsername: quotedThread.author?.username ?? null,
      };
    }

    let communityPublicId: string | null = null;

    if (effectiveCommunityId) {
      const community = await getCommunityById(effectiveCommunityId);

      if (!community) {
        return {
          success: false,
          message: "Community not found.",
        };
      }

      const isOwner =
        community.ownerId !== null &&
        String(community.ownerId._id) === String(user._id);

      if (!isOwner) {
        const membership = (await getCommunityMembership(
          community._id,
          user._id,
        )) as { status: string; role: string } | null;

        if (membership?.status !== "active") {
          return {
            success: false,
            message:
              "Only active community members can post or reply in this community.",
          };
        }
      }

      communityPublicId = community.publicId;
    }

    const candidateMentions = extractMentions(text);
    const hashtags = extractHashtags(text);
    const mentions =
      candidateMentions.length > 0
        ? await filterAllowedMentions(user._id, candidateMentions)
        : [];

    await createThreadInDatabase({
      text,
      media,
      mentions,
      hashtags,
      authorId: user._id,
      parentId: parentId ? new Types.ObjectId(parentId) : null,
      quotedThreadId: quotedThreadId
        ? new Types.ObjectId(quotedThreadId)
        : null,
      communityId: effectiveCommunityId,
      replyAudience: parentId
        ? "everyone"
        : (user.defaultReplyAudience ?? "everyone"),
    });

    revalidatePath("/");
    revalidatePath(`/@${user.username}`);

    if (communityPublicId) {
      revalidatePath(`/communities/${communityPublicId}`);
    }

    if (parentId) {
      revalidatePath(`/thread/${parentId}`);
      if (parentThreadMeta?.authorUsername) {
        revalidatePath(
          `/@${parentThreadMeta.authorUsername}/thread/${parentThreadMeta.publicId}`,
        );
      }
      if (parentThreadMeta?.ancestors.length) {
        revalidateAncestorThreadPaths(parentThreadMeta.ancestors);
      }
    }

    if (quotedThreadMeta?.authorUsername) {
      revalidatePath(
        `/@${quotedThreadMeta.authorUsername}/thread/${quotedThreadMeta.publicId}`,
      );
    }

    return {
      success: true,
      message: parentId
        ? "Reply created successfully."
        : quotedThreadId
          ? "Quote created successfully."
          : "Thread created successfully.",
    };
  } catch {
    return {
      success: false,
      message: "Unable to create your thread. Please try again.",
    };
  }
}

// Delete a thread or reply when owned by the user or moderated by a community owner/admin/moderator.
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

    const isAuthor =
      thread.author !== null && String(thread.author._id) === String(user._id);

    const community = thread.communityId
      ? await getCommunityById(thread.communityId)
      : null;

    let canModerateCommunityThread = false;

    if (!isAuthor && community) {
      const isCommunityOwner =
        community.ownerId !== null &&
        String(community.ownerId._id) === String(user._id);

      if (isCommunityOwner) {
        canModerateCommunityThread = true;
      } else {
        const membership = (await getCommunityMembership(
          community._id,
          user._id,
        )) as { status: string; role: string } | null;

        canModerateCommunityThread =
          membership?.status === "active" &&
          (membership.role === "admin" || membership.role === "moderator");
      }
    }

    if (!isAuthor && !canModerateCommunityThread) {
      return {
        success: false,
        message: "You can only delete your own threads and replies.",
      };
    }

    // Identify replies and collect all ancestors before deletion.
    const isReply = thread.parentId !== null;

    const ancestors = isReply ? await getThreadAncestors(thread.parentId) : [];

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

    // Refresh the feed, profile, community page, and full ancestor chain.
    revalidatePath("/");
    revalidatePath(`/@${user.username}`);

    if (community) {
      revalidatePath(`/communities/${community.publicId}`);
    }

    if (thread.author) {
      revalidatePath(`/@${thread.author.username}/thread/${thread.publicId}`);
      revalidatePath(`/@${thread.author.username}`);
    }

    if (isReply && ancestors.length > 0) {
      revalidateAncestorThreadPaths(ancestors);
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

// Fetch the next page of global feed threads for infinite scrolling.
export async function fetchMoreFeedThreads(cursor: FeedCursor, limit = 10) {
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

    const { threads, nextCursor, hasMore } = await getPaginatedFeedThreads({
      limit,
      cursor,
      excludeAuthorId: user._id,
    });

    const feedThreads = await buildThreadCardData(threads, user._id);

    return {
      success: true as const,
      threads: feedThreads,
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

// Fetch the next page of community threads for infinite scrolling.
export async function fetchMoreCommunityThreads(
  communityId: string,
  cursor: FeedCursor,
  limit = 10,
) {
  const { userId } = await auth();

  if (!userId || !/^[a-f\d]{24}$/i.test(communityId)) {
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

    const communityObjectId = new Types.ObjectId(communityId);
    const community = await getCommunityById(communityObjectId);

    if (!community) {
      return {
        success: false as const,
        threads: [],
        nextCursor: null,
        hasMore: false,
      };
    }

    if (community.visibility === "private") {
      const isOwner =
        community.ownerId !== null &&
        String(community.ownerId._id) === String(user._id);

      if (!isOwner) {
        const membership = (await getCommunityMembership(
          community._id,
          user._id,
        )) as { status: string; role: string } | null;

        if (membership?.status !== "active") {
          return {
            success: false as const,
            threads: [],
            nextCursor: null,
            hasMore: false,
          };
        }
      }
    }

    const { threads, nextCursor, hasMore } = await getPaginatedCommunityThreads(
      communityObjectId,
      {
        limit,
        cursor,
      },
    );

    const communityThreads = await buildThreadCardData(threads, user._id);

    return {
      success: true as const,
      threads: communityThreads,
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
