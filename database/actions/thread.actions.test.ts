import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  startSessionMock,
  withTransactionMock,
  endSessionMock,
  threadCreateMock,
  threadFindMock,
  threadFindByIdMock,
  threadFindOneMock,
  threadCountDocumentsMock,
  threadDeleteManyMock,
  threadAggregateMock,
  likeDeleteManyMock,
  repostDeleteManyMock,
  sortMock,
  limitMock,
  populateMock,
  selectMock,
  sessionMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  startSessionMock: vi.fn(),
  withTransactionMock: vi.fn(),
  endSessionMock: vi.fn(),
  threadCreateMock: vi.fn(),
  threadFindMock: vi.fn(),
  threadFindByIdMock: vi.fn(),
  threadFindOneMock: vi.fn(),
  threadCountDocumentsMock: vi.fn(),
  threadDeleteManyMock: vi.fn(),
  threadAggregateMock: vi.fn(),
  likeDeleteManyMock: vi.fn(),
  repostDeleteManyMock: vi.fn(),
  sortMock: vi.fn(),
  limitMock: vi.fn(),
  populateMock: vi.fn(),
  selectMock: vi.fn(),
  sessionMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/thread.model", () => ({
  default: {
    create: threadCreateMock,
    find: threadFindMock,
    findById: threadFindByIdMock,
    findOne: threadFindOneMock,
    countDocuments: threadCountDocumentsMock,
    deleteMany: threadDeleteManyMock,
    aggregate: threadAggregateMock,
  },
}));

vi.mock("@/database/models/like.model", () => ({
  default: {
    deleteMany: likeDeleteManyMock,
  },
}));

vi.mock("@/database/models/repost.model", () => ({
  default: {
    deleteMany: repostDeleteManyMock,
  },
}));

import {
  createThread,
  deleteThread,
  getCommunityThreads,
  getFeedThreads,
  getPaginatedCommunityThreads,
  getPaginatedFeedThreads,
  getReplySummaries,
  getThreadById,
  getThreadByPublicId,
  getThreadReplies,
  getUserThreadCount,
  getUserThreads,
} from "@/database/actions/thread.actions";

describe("database/actions/thread.actions", () => {
  const authorId = new Types.ObjectId();
  const rootId = new Types.ObjectId();
  const replyId = new Types.ObjectId();
  const nestedReplyId = new Types.ObjectId();

  const mockSession = {
    withTransaction: withTransactionMock,
    endSession: endSessionMock,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    connectToDatabaseMock.mockResolvedValue({
      startSession: startSessionMock,
    });
    startSessionMock.mockResolvedValue(mockSession);
    withTransactionMock.mockImplementation(
      async (callback: () => Promise<void>) => callback(),
    );
    endSessionMock.mockResolvedValue(undefined);

    threadFindMock.mockReturnValue({
      sort: sortMock,
      populate: populateMock,
      select: selectMock,
    });
    threadFindByIdMock.mockReturnValue({
      populate: populateMock,
      select: selectMock,
    });
    threadFindOneMock.mockReturnValue({
      populate: populateMock,
    });

    sortMock.mockReturnValue({ populate: populateMock, limit: limitMock });
    limitMock.mockReturnValue({ populate: populateMock });
    populateMock.mockReturnValue({ lean: leanMock });
    selectMock.mockReturnValue({ session: sessionMock });
    sessionMock.mockReturnValue({ lean: leanMock });
  });

  describe("createThread", () => {
    it("creates a thread with a generated publicId and default empty arrays", async () => {
      const created = { _id: rootId, text: "Hello world" };
      threadCreateMock.mockResolvedValue(created);

      const result = await createThread({
        text: "Hello world",
        authorId,
      });

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(threadCreateMock).toHaveBeenCalledWith({
        publicId: expect.any(String),
        text: "Hello world",
        media: [],
        mentions: [],
        hashtags: [],
        author: authorId,
        parentId: null,
        quotedThreadId: null,
        communityId: null,
        replyAudience: "everyone",
      });
      expect(result).toEqual(created);
    });

    it("persists provided mentions and hashtags", async () => {
      const created = { _id: rootId, text: "Hey @alice #nextjs" };
      threadCreateMock.mockResolvedValue(created);

      await createThread({
        text: "Hey @alice #nextjs",
        mentions: ["alice"],
        hashtags: ["nextjs"],
        authorId,
      });

      expect(threadCreateMock).toHaveBeenCalledWith({
        publicId: expect.any(String),
        text: "Hey @alice #nextjs",
        media: [],
        mentions: ["alice"],
        hashtags: ["nextjs"],
        author: authorId,
        parentId: null,
        quotedThreadId: null,
        communityId: null,
        replyAudience: "everyone",
      });
    });

    it("retries on publicId duplicate-key (11000) errors up to 3 attempts", async () => {
      const duplicateError = { code: 11000, keyPattern: { publicId: 1 } };
      const created = { _id: replyId, text: "Reply" };

      threadCreateMock
        .mockRejectedValueOnce(duplicateError)
        .mockRejectedValueOnce(duplicateError)
        .mockResolvedValueOnce(created);

      const result = await createThread({
        text: "Reply",
        authorId,
        parentId: rootId,
      });

      expect(threadCreateMock).toHaveBeenCalledTimes(3);
      expect(threadCreateMock).toHaveBeenLastCalledWith({
        publicId: expect.any(String),
        text: "Reply",
        media: [],
        mentions: [],
        hashtags: [],
        author: authorId,
        parentId: rootId,
        quotedThreadId: null,
        communityId: null,
        replyAudience: "everyone",
      });
      expect(result).toEqual(created);
    });

    it("throws after exhausting 3 publicId duplicate-key attempts", async () => {
      const duplicateError = { code: 11000, keyPattern: { publicId: 1 } };
      threadCreateMock.mockRejectedValue(duplicateError);

      await expect(createThread({ text: "Hello", authorId })).rejects.toEqual(
        duplicateError,
      );

      expect(threadCreateMock).toHaveBeenCalledTimes(3);
    });

    it("throws immediately on non-publicId errors without retrying", async () => {
      threadCreateMock.mockRejectedValue(new Error("Validation failed"));

      await expect(createThread({ text: "Hello", authorId })).rejects.toThrow(
        "Validation failed",
      );

      expect(threadCreateMock).toHaveBeenCalledTimes(1);
    });

    it.each([null, "boom"])(
      "throws immediately on non-object error %j without retrying",
      async (thrownError) => {
        threadCreateMock.mockRejectedValueOnce(thrownError);

        await expect(createThread({ text: "Hello", authorId })).rejects.toBe(
          thrownError,
        );

        expect(threadCreateMock).toHaveBeenCalledTimes(1);
      },
    );

    it("throws immediately on 11000 duplicate-key errors for unrelated fields", async () => {
      const duplicateError = { code: 11000, keyPattern: { text: 1 } };
      threadCreateMock.mockRejectedValueOnce(duplicateError);

      await expect(createThread({ text: "Hello", authorId })).rejects.toEqual(
        duplicateError,
      );

      expect(threadCreateMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("read queries", () => {
    it("getFeedThreads retrieves global top-level threads newest first", async () => {
      const threads = [{ _id: rootId, text: "Feed post" }];
      leanMock.mockResolvedValue(threads);

      const result = await getFeedThreads();

      expect(threadFindMock).toHaveBeenCalledWith({
        parentId: null,
        communityId: null,
      });
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1 });
      expect(populateMock).toHaveBeenCalledWith(
        "author",
        "name username image hideCounts isPrivate",
      );
      expect(result).toEqual(threads);
    });

    it("getPaginatedFeedThreads returns paginated results with nextCursor and applies cursor filter", async () => {
      const t1 = {
        _id: rootId,
        createdAt: new Date("2026-12-24T10:00:00.000Z"),
        text: "Post 1",
      };
      const t2 = {
        _id: replyId,
        createdAt: new Date("2026-12-24T09:00:00.000Z"),
        text: "Post 2",
      };
      const t3 = {
        _id: nestedReplyId,
        createdAt: new Date("2026-12-24T08:00:00.000Z"),
        text: "Post 3",
      };

      leanMock.mockResolvedValueOnce([t1, t2, t3]);

      const page1 = await getPaginatedFeedThreads({ limit: 2 });

      expect(limitMock).toHaveBeenCalledWith(3);
      expect(page1).toEqual({
        threads: [t1, t2],
        hasMore: true,
        nextCursor: {
          createdAt: "2026-12-24T09:00:00.000Z",
          id: replyId.toString(),
        },
      });

      leanMock.mockResolvedValueOnce([t3]);
      const page2 = await getPaginatedFeedThreads({
        limit: 50,
        cursor: page1.nextCursor,
      });

      expect(limitMock).toHaveBeenLastCalledWith(31);
      expect(threadFindMock).toHaveBeenLastCalledWith({
        parentId: null,
        communityId: null,
        $or: [
          { createdAt: { $lt: new Date("2026-12-24T09:00:00.000Z") } },
          {
            createdAt: new Date("2026-12-24T09:00:00.000Z"),
            _id: { $lt: replyId },
          },
        ],
      });
      expect(page2).toEqual({
        threads: [t3],
        hasMore: false,
        nextCursor: null,
      });

      // Ignores invalid cursor values
      leanMock.mockResolvedValueOnce([]);
      await getPaginatedFeedThreads({
        cursor: { createdAt: "not-a-date", id: "invalid" },
      });
      expect(threadFindMock).toHaveBeenLastCalledWith({
        parentId: null,
        communityId: null,
      });
    });

    it("getCommunityThreads retrieves top-level community threads newest first", async () => {
      const communityId = new Types.ObjectId();
      const threads = [{ _id: rootId, text: "Community post", communityId }];
      leanMock.mockResolvedValue(threads);

      const result = await getCommunityThreads(communityId);

      expect(threadFindMock).toHaveBeenCalledWith({
        communityId,
        parentId: null,
      });
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1 });
      expect(populateMock).toHaveBeenCalledWith(
        "author",
        "name username image hideCounts isPrivate",
      );
      expect(result).toEqual(threads);
    });

    it("getPaginatedCommunityThreads paginates community threads with cursor support", async () => {
      const communityId = new Types.ObjectId();
      const t1 = {
        _id: rootId,
        createdAt: new Date("2026-12-24T10:00:00.000Z"),
      };
      const t2 = {
        _id: replyId,
        createdAt: new Date("2026-12-24T09:00:00.000Z"),
      };

      leanMock.mockResolvedValueOnce([t1, t2]);
      const page1 = await getPaginatedCommunityThreads(communityId, {
        limit: 1,
      });

      expect(page1).toEqual({
        threads: [t1],
        hasMore: true,
        nextCursor: {
          createdAt: "2026-12-24T10:00:00.000Z",
          id: rootId.toString(),
        },
      });

      leanMock.mockResolvedValueOnce([t2]);
      const page2 = await getPaginatedCommunityThreads(communityId, {
        cursor: page1.nextCursor,
      });

      expect(threadFindMock).toHaveBeenLastCalledWith({
        communityId,
        parentId: null,
        $or: [
          { createdAt: { $lt: new Date("2026-12-24T10:00:00.000Z") } },
          {
            createdAt: new Date("2026-12-24T10:00:00.000Z"),
            _id: { $lt: rootId },
          },
        ],
      });
      expect(page2).toEqual({
        threads: [t2],
        hasMore: false,
        nextCursor: null,
      });
    });

    it("getUserThreads retrieves a user's top-level threads newest first", async () => {
      const threads = [{ _id: rootId, text: "User post" }];
      leanMock.mockResolvedValue(threads);

      const result = await getUserThreads(authorId);

      expect(threadFindMock).toHaveBeenCalledWith({
        author: authorId,
        parentId: null,
      });
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1 });
      expect(populateMock).toHaveBeenCalledWith(
        "author",
        "name username image hideCounts isPrivate",
      );
      expect(result).toEqual(threads);
    });

    it("getUserThreadCount counts only top-level threads for the author", async () => {
      threadCountDocumentsMock.mockResolvedValue(7);

      const result = await getUserThreadCount(authorId);

      expect(threadCountDocumentsMock).toHaveBeenCalledWith({
        author: authorId,
        parentId: null,
      });
      expect(result).toBe(7);
    });

    it("getThreadById queries by ID and populates author", async () => {
      const thread = { _id: rootId, text: "Single thread" };
      leanMock.mockResolvedValue(thread);

      const result = await getThreadById(rootId.toString());

      expect(threadFindByIdMock).toHaveBeenCalledWith(rootId.toString());
      expect(populateMock).toHaveBeenCalledWith(
        "author",
        "name username image hideCounts isPrivate",
      );
      expect(result).toEqual(thread);
    });

    it("getThreadByPublicId queries top-level thread and matches author username", async () => {
      const thread = { _id: rootId, publicId: "pub_123" };
      leanMock.mockResolvedValue(thread);

      const result = await getThreadByPublicId("pub_123", "alice");

      expect(threadFindOneMock).toHaveBeenCalledWith({
        publicId: "pub_123",
        parentId: null,
      });
      expect(populateMock).toHaveBeenCalledWith({
        path: "author",
        match: { username: "alice" },
        select: "name username image hideCounts isPrivate",
      });
      expect(result).toEqual(thread);
    });

    it("getThreadReplies retrieves replies in chronological order", async () => {
      const replies = [{ _id: replyId, text: "First reply" }];
      leanMock.mockResolvedValue(replies);

      const result = await getThreadReplies(rootId.toString());

      expect(threadFindMock).toHaveBeenCalledWith({
        parentId: rootId.toString(),
      });
      expect(sortMock).toHaveBeenCalledWith({ createdAt: 1 });
      expect(populateMock).toHaveBeenCalledWith(
        "author",
        "name username image hideCounts isPrivate",
      );
      expect(result).toEqual(replies);
    });
  });

  describe("getReplySummaries", () => {
    it("returns an empty object without querying when parentIds is empty", async () => {
      const result = await getReplySummaries([]);

      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(threadAggregateMock).not.toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it("returns an empty object when no replies exist for the given parents", async () => {
      threadAggregateMock.mockResolvedValue([]);

      const result = await getReplySummaries([rootId]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(threadAggregateMock).toHaveBeenCalledTimes(1);
      expect(threadFindMock).not.toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it("maps reply counts and latest reply previews including missing authors", async () => {
      const secondRootId = new Types.ObjectId();
      const secondReplyId = new Types.ObjectId();

      threadAggregateMock.mockResolvedValue([
        { _id: rootId, count: 3, latestReplyId: replyId },
        { _id: secondRootId, count: 1, latestReplyId: secondReplyId },
      ]);
      leanMock.mockResolvedValue([
        {
          _id: replyId,
          text: "Newest reply",
          media: [{ url: "https://utfs.io/f/img.png", key: "img" }],
          author: {
            _id: authorId,
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
          },
        },
        {
          _id: secondReplyId,
          text: "Orphan reply",
          media: [],
          author: null,
        },
      ]);

      const result = await getReplySummaries([rootId, secondRootId]);

      expect(threadFindMock).toHaveBeenCalledWith({
        _id: { $in: [replyId, secondReplyId] },
      });
      expect(populateMock).toHaveBeenCalledWith(
        "author",
        "name username image",
      );
      expect(result).toEqual({
        [rootId.toString()]: {
          replyCount: 3,
          latestReply: {
            id: replyId.toString(),
            text: "Newest reply",
            hasMedia: true,
            author: {
              name: "Alice",
              username: "alice",
              image: "https://img.clerk.com/alice.png",
            },
          },
        },
        [secondRootId.toString()]: {
          replyCount: 1,
          latestReply: null,
        },
      });
    });
  });

  describe("deleteThread", () => {
    it("returns deletedCount 0 and ends session when target thread is not found", async () => {
      leanMock.mockResolvedValue(null);

      const result = await deleteThread(rootId);

      expect(startSessionMock).toHaveBeenCalledTimes(1);
      expect(threadFindByIdMock).toHaveBeenCalledWith(rootId);
      expect(selectMock).toHaveBeenCalledWith("_id parentId");
      expect(sessionMock).toHaveBeenCalledWith(mockSession);
      expect(likeDeleteManyMock).not.toHaveBeenCalled();
      expect(repostDeleteManyMock).not.toHaveBeenCalled();
      expect(threadDeleteManyMock).not.toHaveBeenCalled();
      expect(endSessionMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ deletedCount: 0, deletedMediaKeys: [] });
    });

    it("deletes only the reply and its likes and reposts when target has a parentId", async () => {
      leanMock
        .mockResolvedValueOnce({ _id: replyId, parentId: rootId })
        .mockResolvedValueOnce([{ media: [{ key: "reply-img-1" }] }]);
      likeDeleteManyMock.mockResolvedValue({ deletedCount: 2 });
      repostDeleteManyMock.mockResolvedValue({ deletedCount: 0 });
      threadDeleteManyMock.mockResolvedValue({ deletedCount: 1 });

      const result = await deleteThread(replyId);

      expect(threadFindMock).toHaveBeenCalledTimes(1);
      expect(threadFindMock).toHaveBeenCalledWith({
        _id: { $in: [replyId] },
        "media.0": { $exists: true },
      });
      expect(likeDeleteManyMock).toHaveBeenCalledWith(
        { threadId: { $in: [replyId] } },
        { session: mockSession },
      );
      expect(repostDeleteManyMock).toHaveBeenCalledWith(
        { threadId: { $in: [replyId] } },
        { session: mockSession },
      );
      expect(threadDeleteManyMock).toHaveBeenCalledWith(
        { _id: { $in: [replyId] } },
        { session: mockSession },
      );
      expect(endSessionMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        deletedCount: 1,
        deletedMediaKeys: ["reply-img-1"],
      });
    });

    it("recursively collects descendant replies and deletes them atomically for a root thread", async () => {
      leanMock
        .mockResolvedValueOnce({ _id: rootId, parentId: null })
        .mockResolvedValueOnce([{ _id: replyId }])
        .mockResolvedValueOnce([{ _id: nestedReplyId }, { _id: rootId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ media: [{ key: "k1" }, { key: "k2" }] }]);
      likeDeleteManyMock.mockResolvedValue({ deletedCount: 5 });
      repostDeleteManyMock.mockResolvedValue({ deletedCount: 2 });
      threadDeleteManyMock.mockResolvedValue({ deletedCount: 3 });

      const result = await deleteThread(rootId);

      expect(threadFindMock).toHaveBeenNthCalledWith(1, {
        parentId: { $in: [rootId] },
      });
      expect(threadFindMock).toHaveBeenNthCalledWith(2, {
        parentId: { $in: [replyId] },
      });
      expect(threadFindMock).toHaveBeenNthCalledWith(3, {
        parentId: { $in: [nestedReplyId] },
      });
      expect(likeDeleteManyMock).toHaveBeenCalledWith(
        { threadId: { $in: [rootId, replyId, nestedReplyId] } },
        { session: mockSession },
      );
      expect(repostDeleteManyMock).toHaveBeenCalledWith(
        { threadId: { $in: [rootId, replyId, nestedReplyId] } },
        { session: mockSession },
      );
      expect(threadDeleteManyMock).toHaveBeenCalledWith(
        { _id: { $in: [rootId, replyId, nestedReplyId] } },
        { session: mockSession },
      );
      expect(endSessionMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        deletedCount: 3,
        deletedMediaKeys: ["k1", "k2"],
      });
    });

    it("always ends the session even when the transaction throws", async () => {
      withTransactionMock.mockRejectedValue(new Error("Transaction aborted"));

      await expect(deleteThread(rootId)).rejects.toThrow("Transaction aborted");
      expect(endSessionMock).toHaveBeenCalledTimes(1);
    });
  });
});
