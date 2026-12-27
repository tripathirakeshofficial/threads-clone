import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import { getBookmarkedThreadIds } from "@/database/actions/bookmark.actions";
import { getFollowStatuses } from "@/database/actions/follow.actions";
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
import type { FollowStatus } from "@/database/models/follow.model";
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

export interface ThreadCardCommunityData {
  publicId: string;
  name: string;
  visibility: "public" | "private";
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
  community: ThreadCardCommunityData | null;
  likeCount: number;
  isLiked: boolean;
  repostCount: number;
  quoteCount: number;
  isReposted: boolean;
  isBookmarked: boolean;
  canRepostOrQuote: boolean;
  hideCounts: boolean;
  followStatus: FollowStatus | "none";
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

  const currentUserIdString = currentUserId ? String(currentUserId) : "";

  const threadIds = validThreads.map(
    (thread) => new Types.ObjectId(String(thread._id)),
  );

  const rootThreadIds = validThreads
    .filter((thread) => thread.parentId === null)
    .map((thread) => new Types.ObjectId(String(thread._id)));

  const authorIdStrings = Array.from(
    new Set(validThreads.map((thread) => String(thread.author._id))),
  );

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

  // Guests can see counts (unless author hides them) but cannot have personal like/repost/bookmark/follow records.
  const [
    likeCounts,
    likedThreadIds,
    bookmarkedThreadIds,
    replySummaries,
    repostCounts,
    quoteCounts,
    repostedThreadIds,
    quotedThreads,
    viewerControls,
    followStatuses,
  ] = await Promise.all([
    getLikeCounts(threadIds),
    currentUserId
      ? getLikedThreadIds(currentUserId, threadIds)
      : Promise.resolve([]),
    currentUserId
      ? getBookmarkedThreadIds(currentUserId, threadIds)
      : Promise.resolve([]),
    threadIds.length > 0
      ? getReplySummaries(threadIds)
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
    currentUserId
      ? getFollowStatuses(currentUserIdString, authorIdStrings)
      : Promise.resolve<Record<string, FollowStatus | "none">>({}),
  ]);

  // Batch-fetch community metadata (for tag pills & private/inactive checks) in one query.
  const communityIdStrings = Array.from(
    new Set(
      [...validThreads, ...quotedThreads]
        .map((thread) =>
          thread.communityId ? String(thread.communityId) : null,
        )
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const communityMap = new Map<string, ThreadCardCommunityData>();
  const privateCommunityIdSet = new Set<string>();

  if (communityIdStrings.length > 0) {
    await connectToDatabase();

    const communities = await Community.find({
      _id: { $in: communityIdStrings.map((id) => new Types.ObjectId(id)) },
    })
      .select("_id publicId name visibility status")
      .lean<
        Array<{
          _id: Types.ObjectId;
          publicId: string;
          name: string;
          visibility: "public" | "private";
          status?: string;
        }>
      >();

    for (const community of communities) {
      const idStr = String(community._id);
      communityMap.set(idStr, {
        publicId: community.publicId,
        name: community.name,
        visibility: community.visibility,
      });

      if (
        community.visibility === "private" ||
        (community.status && community.status !== "active")
      ) {
        privateCommunityIdSet.add(idStr);
      }
    }
  }

  const likedThreadIdSet = new Set(likedThreadIds);
  const bookmarkedThreadIdSet = new Set(bookmarkedThreadIds);
  const repostedThreadIdSet = new Set(repostedThreadIds);
  const quotedThreadMap = new Map(
    quotedThreads.map((thread) => [String(thread._id), thread]),
  );

  const viewerHidesCounts = Boolean(viewerControls?.hideCounts);

  return validThreads.map((thread) => {
    const id = String(thread._id);
    const authorId = String(thread.author._id);
    const isReply = thread.parentId !== null;
    const replySummary = replySummaries[id];
    const communityIdStr = thread.communityId
      ? String(thread.communityId)
      : null;
    const community = communityIdStr
      ? (communityMap.get(communityIdStr) ?? null)
      : null;
    const isInRestrictedCommunity = Boolean(
      communityIdStr && privateCommunityIdSet.has(communityIdStr),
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
      authorId,
      currentUserId: currentUserIdString,
      community,
      likeCount: likeCounts[id] ?? 0,
      isLiked: likedThreadIdSet.has(id),
      repostCount: repostCounts[id] ?? 0,
      quoteCount: quoteCounts[id] ?? 0,
      isReposted: repostedThreadIdSet.has(id),
      isBookmarked: bookmarkedThreadIdSet.has(id),
      canRepostOrQuote:
        !isReply && !thread.author.isPrivate && !isInRestrictedCommunity,
      hideCounts: viewerHidesCounts || Boolean(thread.author.hideCounts),
      followStatus: followStatuses[authorId] ?? "none",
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
