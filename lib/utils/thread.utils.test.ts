import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getLikeCountsMock, getLikedThreadIdsMock } = vi.hoisted(() => ({
  getLikeCountsMock: vi.fn(),
  getLikedThreadIdsMock: vi.fn(),
}));

vi.mock("@/database/actions/like.actions", () => ({
  getLikeCounts: getLikeCountsMock,
  getLikedThreadIds: getLikedThreadIdsMock,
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
  });

  it("returns an empty array without querying likes when no valid threads exist", async () => {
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
  });

  it("maps valid threads with like counts and liked state for an authenticated user", async () => {
    getLikeCountsMock.mockResolvedValue({
      [rootThreadId.toString()]: 5,
    });
    getLikedThreadIdsMock.mockResolvedValue([rootThreadId.toString()]);

    const result = await buildThreadCardData(
      [
        {
          _id: rootThreadId,
          publicId: "pub_root",
          text: "Root thread",
          media: [{ url: "https://utfs.io/f/img1.png", key: "img1" }],
          createdAt,
          parentId: null,
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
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

    expect(result).toEqual([
      {
        id: rootThreadId.toString(),
        publicId: "pub_root",
        isReply: false,
        text: "Root thread",
        media: [{ url: "https://utfs.io/f/img1.png", key: "img1" }],
        createdAt,
        authorId: authorId.toString(),
        currentUserId: currentUserId.toString(),
        likeCount: 5,
        isLiked: true,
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
        createdAt,
        authorId: authorId.toString(),
        currentUserId: currentUserId.toString(),
        likeCount: 0,
        isLiked: false,
        author: {
          name: "Alice",
          username: "alice",
          image: "https://img.clerk.com/alice.png",
        },
      },
    ]);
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
          },
        },
      ],
      null,
    );

    expect(getLikeCountsMock).toHaveBeenCalledWith([rootThreadId]);
    expect(getLikedThreadIdsMock).not.toHaveBeenCalled();
    expect(result[0]).toMatchObject({
      currentUserId: "",
      likeCount: 3,
      isLiked: false,
      media: [],
    });
  });
});
