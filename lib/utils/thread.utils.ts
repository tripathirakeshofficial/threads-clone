import "server-only";

import { Types } from "mongoose";

import {
  getLikeCounts,
  getLikedThreadIds,
} from "@/database/actions/like.actions";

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
  createdAt: Date;
  parentId: Types.ObjectId | null;
  author: ThreadAuthor | null;
}

export interface ThreadCardData {
  id: string;
  publicId: string;
  isReply: boolean;
  text: string;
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
  currentUserId: Types.ObjectId,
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

  // Fetch like information in batches instead of querying each thread.
  const [likeCounts, likedThreadIds] = await Promise.all([
    getLikeCounts(threadIds),
    getLikedThreadIds(currentUserId, threadIds),
  ]);

  const likedThreadIdSet = new Set(likedThreadIds);
  const currentUserIdString = String(currentUserId);

  return validThreads.map((thread) => {
    const id = String(thread._id);

    return {
      id,
      publicId: thread.publicId,
      isReply: thread.parentId !== null,
      text: thread.text,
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
