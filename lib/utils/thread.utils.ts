import "server-only";

import { Types } from "mongoose";

import {
  getLikeCounts,
  getLikedThreadIds,
} from "@/database/actions/like.actions";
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
  createdAt: Date;
  authorId: string;
  currentUserId: string;
  likeCount: number;
  isLiked: boolean;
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

  // Guests can see like counts but cannot have liked-thread records.
  const [likeCounts, likedThreadIds] = await Promise.all([
    getLikeCounts(threadIds),
    currentUserId
      ? getLikedThreadIds(currentUserId, threadIds)
      : Promise.resolve([]),
  ]);

  const likedThreadIdSet = new Set(likedThreadIds);
  const currentUserIdString = currentUserId ? String(currentUserId) : "";

  return validThreads.map((thread) => {
    const id = String(thread._id);

    return {
      id,
      publicId: thread.publicId,
      isReply: thread.parentId !== null,
      text: thread.text,
      media: (thread.media ?? []).map((item) => ({
        url: item.url,
        key: item.key,
      })),
      createdAt: thread.createdAt,
      authorId: String(thread.author._id),
      currentUserId: currentUserIdString,
      likeCount: likeCounts[id] ?? 0,
      isLiked: likedThreadIdSet.has(id),
      author: {
        name: thread.author.name,
        username: thread.author.username,
        image: thread.author.image,
      },
    };
  });
}
