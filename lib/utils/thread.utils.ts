import "server-only";

import { Types } from "mongoose";

import {
  getLikeCounts,
  getLikedThreadIds,
} from "@/database/actions/like.actions";
import {
  getReplySummaries,
  type LatestReplyPreview,
  type ReplySummary,
} from "@/database/actions/thread.actions";
import type { IThreadMedia } from "@/database/models/thread.model";

interface ThreadAuthor {
  _id: unknown;
  name: string;
  username: string;
  image: string;
}

interface ThreadInput {
  _id: unknown;
  publicId: string;
  text: string;
  media?: IThreadMedia[];
  mentions?: string[];
  createdAt: Date;
  parentId: Types.ObjectId | null;
  author: ThreadAuthor | null;
}

export interface ThreadCardData {
  id: string;
  publicId: string;
  isReply: boolean;
  text: string;
  media: IThreadMedia[];
  mentions: string[];
  createdAt: Date;
  authorId: string;
  currentUserId: string;
  likeCount: number;
  isLiked: boolean;
  replyCount: number;
  latestReply: LatestReplyPreview | null;
  author: {
    name: string;
    username: string;
    image: string;
  };
}

// Transform thread records into the data required by ThreadCard.
export async function buildThreadCardData(
  threads: ThreadInput[],
  currentUserId: Types.ObjectId | null,
): Promise<ThreadCardData[]> {
  const validThreads = threads.filter(
    (thread): thread is ThreadInput & { author: ThreadAuthor } =>
      Boolean(thread.author),
  );

  if (validThreads.length === 0) {
    return [];
  }

  const threadIds = validThreads.map(
    (thread) => new Types.ObjectId(String(thread._id)),
  );

  const rootThreadIds = validThreads
    .filter((thread) => thread.parentId === null)
    .map((thread) => new Types.ObjectId(String(thread._id)));

  // Guests can see like counts but cannot have liked-thread records.
  const [likeCounts, likedThreadIds, replySummaries] = await Promise.all([
    getLikeCounts(threadIds),
    currentUserId
      ? getLikedThreadIds(currentUserId, threadIds)
      : Promise.resolve([]),
    rootThreadIds.length > 0
      ? getReplySummaries(rootThreadIds)
      : Promise.resolve<Record<string, ReplySummary>>({}),
  ]);

  const likedThreadIdSet = new Set(likedThreadIds);
  const currentUserIdString = currentUserId ? String(currentUserId) : "";

  return validThreads.map((thread) => {
    const id = String(thread._id);
    const replySummary = replySummaries[id];

    return {
      id,
      publicId: thread.publicId,
      isReply: thread.parentId !== null,
      text: thread.text,
      media: (thread.media ?? []).map((item) => ({
        url: item.url,
        key: item.key,
      })),
      mentions: thread.mentions ?? [],
      createdAt: thread.createdAt,
      authorId: String(thread.author._id),
      currentUserId: currentUserIdString,
      likeCount: likeCounts[id] ?? 0,
      isLiked: likedThreadIdSet.has(id),
      replyCount: replySummary?.replyCount ?? 0,
      latestReply: replySummary?.latestReply ?? null,
      author: {
        name: thread.author.name,
        username: thread.author.username,
        image: thread.author.image,
      },
    };
  });
}
