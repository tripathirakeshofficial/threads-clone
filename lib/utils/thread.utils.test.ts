import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getLikeCountsMock,
  getLikedThreadIdsMock,
  getReplySummariesMock,
  getUserInteractionControlsMock,
} = vi.hoisted(() => ({
  getLikeCountsMock: vi.fn(),
  getLikedThreadIdsMock: vi.fn(),
  getReplySummariesMock: vi.fn(),
  getUserInteractionControlsMock: vi.fn(),
}));

vi.mock("@/database/actions/like.actions", () => ({
  getLikeCounts: getLikeCountsMock,
  getLikedThreadIds: getLikedThreadIdsMock,
}));

vi.mock("@/database/actions/settings.actions", () => ({
  getUserInteractionControls: getUserInteractionControlsMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getReplySummaries: getReplySummariesMock,
}));

import { buildThreadCardData } from "@/lib/utils/thread.utils";

describe("lib/utils/thread.utils", () => {
  const currentUserId = new Types.ObjectId();
  const authorId = new Types.ObjectId();
  const rootThreadId = new Types.ObjectId();
  const replyThreadId = new Types.ObjectId();
  const parentThreadId = new Types.ObjectId();
  const createdAt = new Date("2026-12-20T12:00:00.000Z");

  beforeEach(() => {
    vi.clearAllMocks();
    getReplySummariesMock.mockResolvedValue({});
    getUserInteractionControlsMock.mockResolvedValue({
      allowMentions: "everyone",
      defaultReplyAudience: "everyone",
      hideLikeCounts: false,
    });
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
    expect(getReplySummariesMock).not.toHaveBeenCalled();
    expect(getUserInteractionControlsMock).not.toHaveBeenCalled();
  });

  it("maps valid threads with like counts, liked state, mentions, and reply summaries for an authenticated user", async () => {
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
            hideLikeCounts: false,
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

    expect(getLikeCountsMock).toHaveBeenCalledWith([
      rootThreadId,
      replyThreadId,
    ]);
    expect(getLikedThreadIdsMock).toHaveBeenCalledWith(currentUserId, [
      rootThreadId,
      replyThreadId,
    ]);
    expect(getReplySummariesMock).toHaveBeenCalledWith([rootThreadId]);
    expect(getUserInteractionControlsMock).toHaveBeenCalledWith(currentUserId);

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
        likeCount: 5,
        isLiked: true,
        hideLikeCount: false,
        replyCount: 2,
        latestReply,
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
        likeCount: 0,
        isLiked: false,
        hideLikeCount: false,
        replyCount: 0,
        latestReply: null,
        author: {
          name: "Alice",
          username: "alice",
          image: "https://img.clerk.com/alice.png",
        },
      },
    ]);
  });

  it("sets hideLikeCount when either the viewer or the author hides like counts", async () => {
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
      hideLikeCounts: true,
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
            hideLikeCounts: false,
          },
        },
      ],
      currentUserId,
    );
    expect(viewerHiddenResult[0].hideLikeCount).toBe(true);

    getUserInteractionControlsMock.mockResolvedValueOnce({
      allowMentions: "everyone",
      defaultReplyAudience: "everyone",
      hideLikeCounts: false,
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
            hideLikeCounts: true,
          },
        },
      ],
      currentUserId,
    );
    expect(authorHiddenResult[0].hideLikeCount).toBe(true);
  });

  it("skips getLikedThreadIds and sets empty currentUserId for guests", async () => {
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
            hideLikeCounts: true,
          },
        },
      ],
      null,
    );

    expect(getLikeCountsMock).toHaveBeenCalledWith([rootThreadId]);
    expect(getLikedThreadIdsMock).not.toHaveBeenCalled();
    expect(getUserInteractionControlsMock).not.toHaveBeenCalled();
    expect(getReplySummariesMock).toHaveBeenCalledWith([rootThreadId]);
    expect(result[0]).toMatchObject({
      currentUserId: "",
      likeCount: 3,
      isLiked: false,
      hideLikeCount: true,
      replyCount: 0,
      latestReply: null,
      media: [],
      mentions: [],
    });
  });
});
