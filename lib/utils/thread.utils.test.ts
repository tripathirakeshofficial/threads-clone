import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getBookmarkedThreadIdsMock,
  getLikeCountsMock,
  getLikedThreadIdsMock,
  getRepostCountsMock,
  getRepostedThreadIdsMock,
  getReplySummariesMock,
  getQuoteCountsMock,
  getThreadsByIdsMock,
  getUserInteractionControlsMock,
  getFollowStatusesMock,
  communityFindMock,
  communitySelectMock,
  communityLeanMock,
} = vi.hoisted(() => ({
  getBookmarkedThreadIdsMock: vi.fn(),
  getLikeCountsMock: vi.fn(),
  getLikedThreadIdsMock: vi.fn(),
  getRepostCountsMock: vi.fn(),
  getRepostedThreadIdsMock: vi.fn(),
  getReplySummariesMock: vi.fn(),
  getQuoteCountsMock: vi.fn(),
  getThreadsByIdsMock: vi.fn(),
  getUserInteractionControlsMock: vi.fn(),
  getFollowStatusesMock: vi.fn(),
  communityFindMock: vi.fn(),
  communitySelectMock: vi.fn(),
  communityLeanMock: vi.fn(),
}));

vi.mock("@/database/actions/bookmark.actions", () => ({
  getBookmarkedThreadIds: getBookmarkedThreadIdsMock,
}));

vi.mock("@/database/actions/like.actions", () => ({
  getLikeCounts: getLikeCountsMock,
  getLikedThreadIds: getLikedThreadIdsMock,
}));

vi.mock("@/database/actions/repost.actions", () => ({
  getRepostCounts: getRepostCountsMock,
  getRepostedThreadIds: getRepostedThreadIdsMock,
  getQuoteCounts: getQuoteCountsMock,
}));

vi.mock("@/database/actions/settings.actions", () => ({
  getUserInteractionControls: getUserInteractionControlsMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getReplySummaries: getReplySummariesMock,
  getThreadsByIds: getThreadsByIdsMock,
}));

vi.mock("@/database/actions/follow.actions", () => ({
  getFollowStatuses: getFollowStatusesMock,
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    find: communityFindMock,
  },
}));

import { buildThreadCardData } from "@/lib/utils/thread.utils";

describe("lib/utils/thread.utils", () => {
  const currentUserId = new Types.ObjectId();
  const authorId = new Types.ObjectId();
  const quotedAuthorId = new Types.ObjectId();
  const rootThreadId = new Types.ObjectId();
  const replyThreadId = new Types.ObjectId();
  const parentThreadId = new Types.ObjectId();
  const quotedThreadId = new Types.ObjectId();
  const missingQuotedId = new Types.ObjectId();
  const privateQuotedId = new Types.ObjectId();
  const communityId = new Types.ObjectId();
  const createdAt = new Date("2026-12-20T12:00:00.000Z");

  beforeEach(() => {
    vi.clearAllMocks();
    getBookmarkedThreadIdsMock.mockResolvedValue([]);
    getRepostCountsMock.mockResolvedValue({});
    getRepostedThreadIdsMock.mockResolvedValue([]);
    getReplySummariesMock.mockResolvedValue({});
    getQuoteCountsMock.mockResolvedValue({});
    getThreadsByIdsMock.mockResolvedValue([]);
    getFollowStatusesMock.mockResolvedValue({});
    getUserInteractionControlsMock.mockResolvedValue({
      allowMentions: "everyone",
      defaultReplyAudience: "everyone",
      hideCounts: false,
    });
    communityFindMock.mockReturnValue({ select: communitySelectMock });
    communitySelectMock.mockReturnValue({ lean: communityLeanMock });
    communityLeanMock.mockResolvedValue([]);
  });

  it("returns an empty array without querying likes or replies when no valid threads exist", async () => {
    expect(await buildThreadCardData([], currentUserId)).toEqual([]);

    expect(
      await buildThreadCardData(
        [
          {
            _id: rootThreadId,
            publicId: "pub_orphan",
            text: "Orphan thread",
            createdAt,
            parentId: null,
            author: null,
          },
        ],
        currentUserId,
      ),
    ).toEqual([]);

    expect(getLikeCountsMock).not.toHaveBeenCalled();
    expect(getLikedThreadIdsMock).not.toHaveBeenCalled();
    expect(getBookmarkedThreadIdsMock).not.toHaveBeenCalled();
    expect(getRepostCountsMock).not.toHaveBeenCalled();
    expect(getRepostedThreadIdsMock).not.toHaveBeenCalled();
    expect(getReplySummariesMock).not.toHaveBeenCalled();
    expect(getQuoteCountsMock).not.toHaveBeenCalled();
    expect(getUserInteractionControlsMock).not.toHaveBeenCalled();
  });

  it("maps valid threads with like counts, liked state, repost/quote counts, mentions, and reply summaries for an authenticated user", async () => {
    const latestReply = {
      id: replyThreadId.toString(),
      text: "Latest reply text",
      hasMedia: false,
      author: {
        name: "Bob",
        username: "bob",
        image: "https://img.clerk.com/bob.png",
      },
    };

    getLikeCountsMock.mockResolvedValue({
      [rootThreadId.toString()]: 5,
    });
    getLikedThreadIdsMock.mockResolvedValue([rootThreadId.toString()]);
    getRepostCountsMock.mockResolvedValue({
      [rootThreadId.toString()]: 2,
    });
    getRepostedThreadIdsMock.mockResolvedValue([rootThreadId.toString()]);
    getQuoteCountsMock.mockResolvedValue({
      [rootThreadId.toString()]: 1,
    });
    getReplySummariesMock.mockResolvedValue({
      [rootThreadId.toString()]: {
        replyCount: 2,
        latestReply,
      },
    });

    const result = await buildThreadCardData(
      [
        {
          _id: rootThreadId,
          publicId: "pub_root",
          text: "Root thread @bob",
          media: [{ url: "https://utfs.io/f/img1.png", key: "img1" }],
          mentions: ["bob"],
          createdAt,
          parentId: null,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
            hideCounts: false,
          },
        },
        {
          _id: replyThreadId,
          publicId: "pub_reply",
          text: "Reply thread",
          createdAt,
          parentId: parentThreadId,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
          },
        },
        {
          _id: new Types.ObjectId(),
          publicId: "pub_deleted_author",
          text: "Should be skipped",
          createdAt,
          parentId: null,
          author: null,
        },
      ],
      currentUserId,
    );

    expect(result).toEqual([
      {
        id: rootThreadId.toString(),
        publicId: "pub_root",
        isReply: false,
        text: "Root thread @bob",
        media: [{ url: "https://utfs.io/f/img1.png", key: "img1" }],
        mentions: ["bob"],
        createdAt,
        authorId: authorId.toString(),
        currentUserId: currentUserId.toString(),
        community: null,
        likeCount: 5,
        isLiked: true,
        repostCount: 2,
        quoteCount: 1,
        isReposted: true,
        isBookmarked: false,
        canRepostOrQuote: true,
        hideCounts: false,
        followStatus: "none",
        replyCount: 2,
        latestReply,
        quotedThread: null,
        author: {
          name: "Alice",
          username: "alice",
          image: "https://img.clerk.com/alice.png",
        },
      },
      {
        id: replyThreadId.toString(),
        publicId: "pub_reply",
        isReply: true,
        text: "Reply thread",
        media: [],
        mentions: [],
        createdAt,
        authorId: authorId.toString(),
        currentUserId: currentUserId.toString(),
        community: null,
        likeCount: 0,
        isLiked: false,
        repostCount: 0,
        quoteCount: 0,
        isReposted: false,
        isBookmarked: false,
        canRepostOrQuote: false,
        hideCounts: false,
        followStatus: "none",
        replyCount: 0,
        latestReply: null,
        quotedThread: null,
        author: {
          name: "Alice",
          username: "alice",
          image: "https://img.clerk.com/alice.png",
        },
      },
    ]);
  });

  it("hydrates available, unavailable/deleted, and private quoted threads and enforces repost eligibility", async () => {
    const tAvailable = new Types.ObjectId();
    const tDeletedQuote = new Types.ObjectId();
    const tPrivateQuote = new Types.ObjectId();
    const tPrivateAuthor = new Types.ObjectId();
    const tPrivateCommunity = new Types.ObjectId();
    const tPublicCommunity = new Types.ObjectId();
    const inactiveCommunityId = new Types.ObjectId();

    communityLeanMock.mockResolvedValueOnce([
      { _id: communityId, visibility: "private", status: "active" },
      { _id: inactiveCommunityId, visibility: "public", status: "inactive" },
    ]);

    getThreadsByIdsMock.mockResolvedValueOnce([
      {
        _id: quotedThreadId,
        publicId: "pub_q",
        text: "Quoted body",
        media: [{ url: "https://utfs.io/f/q.png", key: "q1" }],
        createdAt,
        parentId: null,
        author: {
          _id: quotedAuthorId,
          name: "Charlie",
          username: "charlie",
          image: "https://img.clerk.com/charlie.png",
          isPrivate: false,
        },
      },
      {
        _id: privateQuotedId,
        publicId: "pub_pq",
        text: "Secret",
        createdAt,
        parentId: null,
        author: {
          _id: quotedAuthorId,
          name: "Secret",
          username: "secret",
          image: "",
          isPrivate: true,
        },
      },
    ]);

    const result = await buildThreadCardData(
      [
        {
          _id: tAvailable,
          publicId: "pub_1",
          text: "Quoting Charlie",
          createdAt,
          parentId: null,
          quotedThreadId,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "",
            hideCounts: false,
            isPrivate: false,
          },
        },
        {
          _id: tDeletedQuote,
          publicId: "pub_2",
          text: "Quoting deleted",
          createdAt,
          parentId: null,
          quotedThreadId: missingQuotedId,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "",
          },
        },
        {
          _id: tPrivateQuote,
          publicId: "pub_3",
          text: "Quoting private",
          createdAt,
          parentId: null,
          quotedThreadId: privateQuotedId,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "",
          },
        },
        {
          _id: tPrivateAuthor,
          publicId: "pub_4",
          text: "Private author",
          createdAt,
          parentId: null,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "",
            isPrivate: true,
          },
        },
        {
          _id: tPrivateCommunity,
          publicId: "pub_5",
          text: "Private comm post",
          createdAt,
          parentId: null,
          communityId,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "",
            isPrivate: false,
          },
        },
        {
          _id: tPublicCommunity,
          publicId: "pub_6",
          text: "Inactive comm post",
          createdAt,
          parentId: null,
          communityId: inactiveCommunityId,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "",
            isPrivate: false,
          },
        },
      ],
      currentUserId,
    );

    expect(result[0].quotedThread).toEqual({
      id: quotedThreadId.toString(),
      publicId: "pub_q",
      text: "Quoted body",
      media: [{ url: "https://utfs.io/f/q.png", key: "q1" }],
      createdAt,
      isUnavailable: false,
      author: {
        name: "Charlie",
        username: "charlie",
        image: "https://img.clerk.com/charlie.png",
      },
    });
    expect(result[1].quotedThread).toEqual({
      id: missingQuotedId.toString(),
      isUnavailable: true,
      unavailableReason: "This thread is no longer available.",
    });
    expect(result[2].quotedThread).toEqual({
      id: privateQuotedId.toString(),
      isUnavailable: true,
      unavailableReason: "This thread is from a private account or community.",
    });
    expect(result[3].canRepostOrQuote).toBe(false);
    expect(result[4].canRepostOrQuote).toBe(false);
    expect(result[5].canRepostOrQuote).toBe(false);
  });

  it("sets hideCounts when either the viewer or the author hides counts", async () => {
    const otherAuthorId = new Types.ObjectId();
    const secondThreadId = new Types.ObjectId();

    getLikeCountsMock.mockResolvedValue({
      [rootThreadId.toString()]: 10,
      [secondThreadId.toString()]: 4,
    });
    getLikedThreadIdsMock.mockResolvedValue([]);
    getUserInteractionControlsMock.mockResolvedValueOnce({
      allowMentions: "everyone",
      defaultReplyAudience: "everyone",
      hideCounts: true,
    });

    const viewerHiddenResult = await buildThreadCardData(
      [
        {
          _id: rootThreadId,
          publicId: "pub_1",
          text: "Post 1",
          createdAt,
          parentId: null,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
            hideCounts: false,
          },
        },
      ],
      currentUserId,
    );
    expect(viewerHiddenResult[0].hideCounts).toBe(true);

    getUserInteractionControlsMock.mockResolvedValueOnce({
      allowMentions: "everyone",
      defaultReplyAudience: "everyone",
      hideCounts: false,
    });

    const authorHiddenResult = await buildThreadCardData(
      [
        {
          _id: secondThreadId,
          publicId: "pub_2",
          text: "Post 2",
          createdAt,
          parentId: null,
          author: {
            _id: otherAuthorId,
            name: "Bob",
            username: "bob",
            image: "https://img.clerk.com/bob.png",
            hideCounts: true,
          },
        },
      ],
      currentUserId,
    );
    expect(authorHiddenResult[0].hideCounts).toBe(true);
  });

  it("skips getLikedThreadIds and getRepostedThreadIds and sets empty currentUserId for guests", async () => {
    getLikeCountsMock.mockResolvedValue({
      [rootThreadId.toString()]: 3,
    });

    const result = await buildThreadCardData(
      [
        {
          _id: rootThreadId,
          publicId: "pub_root",
          text: "Guest visible thread",
          createdAt,
          parentId: null,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
            hideCounts: true,
          },
        },
      ],
      null,
    );

    expect(getLikeCountsMock).toHaveBeenCalledWith([rootThreadId]);
    expect(getLikedThreadIdsMock).not.toHaveBeenCalled();
    expect(getBookmarkedThreadIdsMock).not.toHaveBeenCalled();
    expect(getRepostedThreadIdsMock).not.toHaveBeenCalled();
    expect(getUserInteractionControlsMock).not.toHaveBeenCalled();
    expect(getReplySummariesMock).toHaveBeenCalledWith([rootThreadId]);
    expect(result[0]).toMatchObject({
      currentUserId: "",
      likeCount: 3,
      isLiked: false,
      repostCount: 0,
      quoteCount: 0,
      isReposted: false,
      isBookmarked: false,
      canRepostOrQuote: true,
      hideCounts: true,
      replyCount: 0,
      latestReply: null,
      quotedThread: null,
      media: [],
      mentions: [],
    });
  });
});
