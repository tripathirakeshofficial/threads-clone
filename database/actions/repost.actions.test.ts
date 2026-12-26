import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  repostUpdateOneMock,
  repostDeleteOneMock,
  repostAggregateMock,
  repostFindMock,
  threadAggregateMock,
  sortMock,
  skipMock,
  limitMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  repostUpdateOneMock: vi.fn(),
  repostDeleteOneMock: vi.fn(),
  repostAggregateMock: vi.fn(),
  repostFindMock: vi.fn(),
  threadAggregateMock: vi.fn(),
  sortMock: vi.fn(),
  skipMock: vi.fn(),
  limitMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/repost.model", () => ({
  default: {
    updateOne: repostUpdateOneMock,
    deleteOne: repostDeleteOneMock,
    aggregate: repostAggregateMock,
    find: repostFindMock,
  },
}));

vi.mock("@/database/models/thread.model", () => ({
  default: {
    aggregate: threadAggregateMock,
  },
}));

import {
  createRepost,
  deleteRepost,
  getQuoteCounts,
  getRepostCounts,
  getRepostedThreadIds,
  getUserRepostRecords,
} from "@/database/actions/repost.actions";

describe("database/actions/repost.actions", () => {
  const userId = new Types.ObjectId();
  const threadId1 = new Types.ObjectId();
  const threadId2 = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    repostFindMock.mockReturnValue({
      lean: leanMock,
      sort: sortMock,
    });
    sortMock.mockReturnValue({ skip: skipMock });
    skipMock.mockReturnValue({ limit: limitMock });
    limitMock.mockReturnValue({ lean: leanMock });
  });

  it("createRepost upserts a unique user/thread repost", async () => {
    const updateResult = { acknowledged: true, upsertedCount: 1 };
    repostUpdateOneMock.mockResolvedValueOnce(updateResult);

    const result = await createRepost(userId, threadId1);

    expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
    expect(repostUpdateOneMock).toHaveBeenCalledWith(
      { userId, threadId: threadId1 },
      { $setOnInsert: { userId, threadId: threadId1 } },
      { upsert: true },
    );
    expect(result).toEqual(updateResult);
  });

  it("deleteRepost deletes the user/thread repost", async () => {
    const deleteResult = { acknowledged: true, deletedCount: 1 };
    repostDeleteOneMock.mockResolvedValueOnce(deleteResult);

    const result = await deleteRepost(userId, threadId1);

    expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
    expect(repostDeleteOneMock).toHaveBeenCalledWith({
      userId,
      threadId: threadId1,
    });
    expect(result).toEqual(deleteResult);
  });

  describe("getRepostCounts", () => {
    it("returns an empty object without aggregating when threadIds is empty", async () => {
      const result = await getRepostCounts([]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(repostAggregateMock).not.toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it("aggregates repost counts by threadId", async () => {
      repostAggregateMock.mockResolvedValueOnce([
        { _id: threadId1, count: 4 },
        { _id: threadId2, count: 1 },
      ]);

      const result = await getRepostCounts([threadId1, threadId2]);

      expect(repostAggregateMock).toHaveBeenCalledWith([
        { $match: { threadId: { $in: [threadId1, threadId2] } } },
        { $group: { _id: "$threadId", count: { $sum: 1 } } },
      ]);
      expect(result).toEqual({
        [threadId1.toString()]: 4,
        [threadId2.toString()]: 1,
      });
    });
  });

  describe("getQuoteCounts", () => {
    it("returns an empty object without aggregating when threadIds is empty", async () => {
      const result = await getQuoteCounts([]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(threadAggregateMock).not.toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it("aggregates top-level quote counts by quotedThreadId", async () => {
      threadAggregateMock.mockResolvedValueOnce([{ _id: threadId1, count: 3 }]);

      const result = await getQuoteCounts([threadId1, threadId2]);

      expect(threadAggregateMock).toHaveBeenCalledWith([
        {
          $match: {
            quotedThreadId: { $in: [threadId1, threadId2] },
            parentId: null,
          },
        },
        { $group: { _id: "$quotedThreadId", count: { $sum: 1 } } },
      ]);
      expect(result).toEqual({
        [threadId1.toString()]: 3,
      });
    });
  });

  describe("getRepostedThreadIds", () => {
    it("returns an empty array without querying when threadIds is empty", async () => {
      const result = await getRepostedThreadIds(userId, []);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(repostFindMock).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("returns string IDs of threads reposted by the user", async () => {
      leanMock.mockResolvedValueOnce([{ threadId: threadId1 }]);

      const result = await getRepostedThreadIds(userId, [threadId1, threadId2]);

      expect(repostFindMock).toHaveBeenCalledWith(
        { userId, threadId: { $in: [threadId1, threadId2] } },
        { threadId: 1, _id: 0 },
      );
      expect(result).toEqual([threadId1.toString()]);
    });
  });

  describe("getUserRepostRecords", () => {
    it("returns paginated repost records with isNext true when extra record exists", async () => {
      const d1 = new Date("2026-12-25T10:00:00.000Z");
      const d2 = new Date("2026-12-25T09:00:00.000Z");
      leanMock.mockResolvedValueOnce([
        { threadId: threadId1, createdAt: d1 },
        { threadId: threadId2, createdAt: d2 },
      ]);

      const result = await getUserRepostRecords(userId, 2, 1);

      expect(repostFindMock).toHaveBeenCalledWith(
        { userId },
        { threadId: 1, createdAt: 1, _id: 0 },
      );
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1 });
      expect(skipMock).toHaveBeenCalledWith(1);
      expect(limitMock).toHaveBeenCalledWith(2);
      expect(result).toEqual({
        items: [{ threadId: threadId1, createdAt: d1 }],
        isNext: true,
      });
    });

    it("clamps pageNumber and pageSize and sets isNext false when no extra record exists", async () => {
      leanMock.mockResolvedValueOnce([]);

      const result = await getUserRepostRecords(userId, 0, 100);

      expect(skipMock).toHaveBeenCalledWith(0);
      expect(limitMock).toHaveBeenCalledWith(51);
      expect(result).toEqual({
        items: [],
        isNext: false,
      });
    });
  });
});
