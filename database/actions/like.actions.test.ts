import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  updateOneMock,
  deleteOneMock,
  aggregateMock,
  findMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  updateOneMock: vi.fn(),
  deleteOneMock: vi.fn(),
  aggregateMock: vi.fn(),
  findMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/like.model", () => ({
  default: {
    updateOne: updateOneMock,
    deleteOne: deleteOneMock,
    aggregate: aggregateMock,
    find: findMock,
  },
}));

import {
  createLike,
  deleteLike,
  getLikeCounts,
  getLikedThreadIds,
} from "@/database/actions/like.actions";

describe("database/actions/like.actions", () => {
  const userId = new Types.ObjectId();
  const threadId1 = new Types.ObjectId();
  const threadId2 = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    findMock.mockReturnValue({ lean: leanMock });
  });

  describe("createLike", () => {
    it("upserts a like using $setOnInsert to prevent duplicates", async () => {
      const updateResult = { acknowledged: true, upsertedCount: 1 };
      updateOneMock.mockResolvedValue(updateResult);

      const result = await createLike(userId, threadId1);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(updateOneMock).toHaveBeenCalledWith(
        { userId, threadId: threadId1 },
        { $setOnInsert: { userId, threadId: threadId1 } },
        { upsert: true },
      );
      expect(result).toEqual(updateResult);
    });
  });

  describe("deleteLike", () => {
    it("deletes the matching like record", async () => {
      const deleteResult = { acknowledged: true, deletedCount: 1 };
      deleteOneMock.mockResolvedValue(deleteResult);

      const result = await deleteLike(userId, threadId1);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(deleteOneMock).toHaveBeenCalledWith({
        userId,
        threadId: threadId1,
      });
      expect(result).toEqual(deleteResult);
    });
  });

  describe("getLikeCounts", () => {
    it("returns an empty object without aggregating when threadIds is empty", async () => {
      const result = await getLikeCounts([]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(aggregateMock).not.toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it("aggregates like counts and maps ObjectId keys to strings", async () => {
      aggregateMock.mockResolvedValue([
        { _id: threadId1, count: 4 },
        { _id: threadId2, count: 1 },
      ]);

      const result = await getLikeCounts([threadId1, threadId2]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(aggregateMock).toHaveBeenCalledWith([
        { $match: { threadId: { $in: [threadId1, threadId2] } } },
        { $group: { _id: "$threadId", count: { $sum: 1 } } },
      ]);
      expect(result).toEqual({
        [threadId1.toString()]: 4,
        [threadId2.toString()]: 1,
      });
    });
  });

  describe("getLikedThreadIds", () => {
    it("returns an empty array without querying when threadIds is empty", async () => {
      const result = await getLikedThreadIds(userId, []);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(findMock).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("queries liked threads with projection and returns string IDs", async () => {
      leanMock.mockResolvedValue([{ threadId: threadId1 }]);

      const result = await getLikedThreadIds(userId, [threadId1, threadId2]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(findMock).toHaveBeenCalledWith(
        { userId, threadId: { $in: [threadId1, threadId2] } },
        { threadId: 1, _id: 0 },
      );
      expect(leanMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual([threadId1.toString()]);
    });
  });
});
