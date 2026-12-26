import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import {
  getLikeCounts,
  getLikedThreadIds,
} from "@/database/actions/like.actions";
import {
  getQuoteCounts,
  getRepostCounts,
  getRepostedThreadIds,
} from "@/database/actions/repost.actions";
import { getUserInteractionControls } from "@/database/actions/settings.actions";
import {
  getReplySummaries,
  getThreadsByIds,
  type LatestReplyPreview,
  type ReplySummary,
} from "@/database/actions/thread.actions";
import Community from "@/database/models/community.model";
import type { IThreadMedia } from "@/database/models/thread.model";

interface ThreadAuthor {
  _id: unknown;
  name: string;
  username: string;
  image: string;
  hideCounts?: boolean;
  isPrivate?: boolean;
}

interface ThreadInput {
  _id: unknown;
  publicId: string;
  text: string;
  media?: IThreadMedia[];
  mentions?: string[];
  createdAt: Date;
  parentId: Types.ObjectId | null;
  quotedThreadId?: Types.ObjectId | null;
  communityId?: Types.ObjectId | null;
  author: ThreadAuthor | null;
}

export interface QuotedThreadPreview {
  id: string;
  publicId: string;
  text: string;
  media: IThreadMedia[];
  createdAt: Date;
  isUnavailable: false;
  author: {
    name: string;
    username: string;
    image: string;
  };
}

export interface UnavailableQuotedThread {
  id: string;
  isUnavailable: true;
  unavailableReason: string;
}

export type QuotedThreadData = QuotedThreadPreview | UnavailableQuotedThread;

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
  repostCount: number;
  quoteCount: number;
  isReposted: boolean;
  canRepostOrQuote: boolean;
  hideCounts: boolean;
  replyCount: number;
  latestReply: LatestReplyPreview | null;
  quotedThread: QuotedThreadData | null;
  repostedBy?: {
    name: string;
    username: string;
    repostedAt: Date;
  } | null;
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

  const quotedThreadIdStrings = Array.from(
    new Set(
      validThreads
        .map((thread) =>
          thread.quotedThreadId ? String(thread.quotedThreadId) : null,
        )
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const quotedThreadObjectIds = quotedThreadIdStrings.map(
    (id) => new Types.ObjectId(id),
  );

  // Guests can see counts (unless author hides them) but cannot have personal like/repost records.
  const [
    likeCounts,
    likedThreadIds,
    replySummaries,
    repostCounts,
    quoteCounts,
    repostedThreadIds,
    quotedThreads,
    viewerControls,
  ] = await Promise.all([
    getLikeCounts(threadIds),
    currentUserId
      ? getLikedThreadIds(currentUserId, threadIds)
      : Promise.resolve([]),
    rootThreadIds.length > 0
      ? getReplySummaries(rootThreadIds)
      : Promise.resolve<Record<string, ReplySummary>>({}),
    rootThreadIds.length > 0
      ? getRepostCounts(rootThreadIds)
      : Promise.resolve<Record<string, number>>({}),
    rootThreadIds.length > 0
      ? getQuoteCounts(rootThreadIds)
      : Promise.resolve<Record<string, number>>({}),
    currentUserId && rootThreadIds.length > 0
      ? getRepostedThreadIds(currentUserId, rootThreadIds)
      : Promise.resolve([]),
    quotedThreadObjectIds.length > 0
      ? getThreadsByIds(quotedThreadObjectIds)
      : Promise.resolve([]),
    currentUserId
      ? getUserInteractionControls(currentUserId)
      : Promise.resolve(null),
  ]);

  // Identify private or inactive communities referenced by either main or quoted threads.
  const communityIdStrings = Array.from(
    new Set(
      [...validThreads, ...quotedThreads]
        .map((thread) =>
          thread.communityId ? String(thread.communityId) : null,
        )
        .filter((id): id is string => Boolean(id)),
    ),
  );

  let privateCommunityIdSet = new Set<string>();

  if (communityIdStrings.length > 0) {
    await connectToDatabase();

    const restrictedCommunities = await Community.find({
      _id: { $in: communityIdStrings.map((id) => new Types.ObjectId(id)) },
      $or: [{ visibility: "private" }, { status: { $ne: "active" } }],
    })
      .select("_id")
      .lean<Array<{ _id: Types.ObjectId }>>();

    privateCommunityIdSet = new Set(
      restrictedCommunities.map((community) => String(community._id)),
    );
  }

  const likedThreadIdSet = new Set(likedThreadIds);
  const repostedThreadIdSet = new Set(repostedThreadIds);
  const quotedThreadMap = new Map(
    quotedThreads.map((thread) => [String(thread._id), thread]),
  );

  const currentUserIdString = currentUserId ? String(currentUserId) : "";
  const viewerHidesCounts = Boolean(viewerControls?.hideCounts);

  return validThreads.map((thread) => {
    const id = String(thread._id);
    const isReply = thread.parentId !== null;
    const replySummary = replySummaries[id];
    const isInRestrictedCommunity = Boolean(
      thread.communityId &&
      privateCommunityIdSet.has(String(thread.communityId)),
    );

    let quotedThread: QuotedThreadData | null = null;

    if (thread.quotedThreadId) {
      const quotedIdStr = String(thread.quotedThreadId);
      const quoted = quotedThreadMap.get(quotedIdStr);

      if (!quoted || !quoted.author) {
        quotedThread = {
          id: quotedIdStr,
          isUnavailable: true,
          unavailableReason: "This thread is no longer available.",
        };
      } else if (
        quoted.author.isPrivate ||
        (quoted.communityId &&
          privateCommunityIdSet.has(String(quoted.communityId)))
      ) {
        quotedThread = {
          id: quotedIdStr,
          isUnavailable: true,
          unavailableReason:
            "This thread is from a private account or community.",
        };
      } else {
        quotedThread = {
          id: quotedIdStr,
          publicId: quoted.publicId,
          text: quoted.text,
          media: (quoted.media ?? []).map((item) => ({
            url: item.url,
            key: item.key,
          })),
          createdAt: quoted.createdAt,
          isUnavailable: false,
          author: {
            name: quoted.author.name,
            username: quoted.author.username,
            image: quoted.author.image,
          },
        };
      }
    }

    return {
      id,
      publicId: thread.publicId,
      isReply,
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
      repostCount: repostCounts[id] ?? 0,
      quoteCount: quoteCounts[id] ?? 0,
      isReposted: repostedThreadIdSet.has(id),
      canRepostOrQuote:
        !isReply && !thread.author.isPrivate && !isInRestrictedCommunity,
      hideCounts: viewerHidesCounts || Boolean(thread.author.hideCounts),
      replyCount: replySummary?.replyCount ?? 0,
      latestReply: replySummary?.latestReply ?? null,
      quotedThread,
      author: {
        name: thread.author.name,
        username: thread.author.username,
        image: thread.author.image,
      },
    };
  });
}
