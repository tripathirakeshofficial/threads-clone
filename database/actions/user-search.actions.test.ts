import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  userFindMock,
  userAggregateMock,
  userCountDocumentsMock,
  threadAggregateMock,
  selectMock,
  sortMock,
  limitMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  userFindMock: vi.fn(),
  userAggregateMock: vi.fn(),
  userCountDocumentsMock: vi.fn(),
  threadAggregateMock: vi.fn(),
  selectMock: vi.fn(),
  sortMock: vi.fn(),
  limitMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    find: userFindMock,
    aggregate: userAggregateMock,
    countDocuments: userCountDocumentsMock,
  },
}));

vi.mock("@/database/models/thread.model", () => ({
  default: {
    aggregate: threadAggregateMock,
  },
}));

import {
  getSuggestedUsers,
  searchUsers,
  searchUsersByName,
  searchUsersByUsername,
} from "@/database/actions/user-search.actions";

describe("database/actions/user-search.actions", () => {
  const currentUserId = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const secondUserId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    threadAggregateMock.mockResolvedValue([]);

    const queryChain = {
      select: selectMock,
      sort: sortMock,
      limit: limitMock,
      lean: leanMock,
    };

    userFindMock.mockReturnValue(queryChain);
    selectMock.mockReturnValue(queryChain);
    sortMock.mockReturnValue(queryChain);
    limitMock.mockReturnValue(queryChain);
  });

  describe("getSuggestedUsers", () => {
    it("excludes the current user, ranks by thread and mention activity, and respects limit", async () => {
      const alice = {
        _id: userId,
        name: "Alice",
        username: "alice",
        image: "https://img.clerk.com/alice.png",
      };
      const bob = {
        _id: secondUserId,
        name: "Bob",
        username: "bob",
        image: "https://img.clerk.com/bob.png",
      };

      leanMock.mockResolvedValue([alice, bob]);
      threadAggregateMock.mockResolvedValue([
        { _id: userId, threadsCount: 1, mentionsCount: 0 },
        { _id: secondUserId, threadsCount: 2, mentionsCount: 3 },
      ]);

      const result = await getSuggestedUsers(currentUserId, 5);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(userFindMock).toHaveBeenCalledWith({
        _id: { $ne: currentUserId },
      });
      expect(selectMock).toHaveBeenCalledWith("name username image");
      expect(threadAggregateMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual([bob, alice]);
    });

    it("clamps invalid and out-of-range limits", async () => {
      const manyUsers = Array.from({ length: 25 }, (_, i) => ({
        _id: new Types.ObjectId(),
        name: `User ${i}`,
        username: `user_${i}`,
        image: `https://img.clerk.com/user_${i}.png`,
      }));
      leanMock.mockResolvedValue(manyUsers);

      const defaultRes = await getSuggestedUsers(currentUserId, 0);
      expect(defaultRes).toHaveLength(5);

      const maxRes = await getSuggestedUsers(currentUserId, 999);
      expect(maxRes).toHaveLength(20);

      const minRes = await getSuggestedUsers(currentUserId, -1);
      expect(minRes).toHaveLength(1);
    });
  });

  describe("searchUsers", () => {
    it("returns an empty array without connecting when searchTerm is blank", async () => {
      const result = await searchUsers("   ", currentUserId);

      expect(result).toEqual([]);
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(userFindMock).not.toHaveBeenCalled();
    });

    it("excludes the current user, escapes regex characters, and returns up to 20 users", async () => {
      const mockUsers = [
        {
          _id: userId,
          name: "C++ Dev",
          username: "cpp_dev",
          image: "https://img.clerk.com/cpp.png",
        },
      ];
      leanMock.mockResolvedValue(mockUsers);

      const result = await searchUsers("  C++ (dev)  ", currentUserId);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(userFindMock).toHaveBeenCalledWith({
        _id: { $ne: currentUserId },
        $or: [
          { name: { $regex: "C\\+\\+ \\(dev\\)", $options: "i" } },
          { username: { $regex: "C\\+\\+ \\(dev\\)", $options: "i" } },
        ],
      });
      expect(selectMock).toHaveBeenCalledWith("name username image");
      expect(sortMock).toHaveBeenCalledWith({ username: 1 });
      expect(limitMock).toHaveBeenCalledWith(20);
      expect(result).toEqual(mockUsers);
    });
  });

  describe("searchUsersByName", () => {
    it("returns an empty paginated result without connecting when searchTerm is blank", async () => {
      const result = await searchUsersByName("   ", 2, 10);

      expect(result).toEqual({
        results: [],
        total: 0,
        page: 2,
        limit: 10,
        totalPages: 0,
      });
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(userAggregateMock).not.toHaveBeenCalled();
    });

    it("runs relevance-ranked aggregation and counts matching display names", async () => {
      const mockUsers = [
        {
          _id: userId,
          name: "Alice Smith",
          username: "alice",
          image: "https://img.clerk.com/alice.png",
        },
      ];
      userAggregateMock.mockResolvedValue(mockUsers);
      userCountDocumentsMock.mockResolvedValue(25);

      const result = await searchUsersByName("  Alice.S  ", 2, 10);

      const expectedFilter = {
        name: { $regex: "Alice\\.S", $options: "i" },
      };

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(userCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);

      const pipeline = userAggregateMock.mock.calls[0][0];
      expect(pipeline[0]).toEqual({ $match: expectedFilter });
      expect(pipeline[1].$addFields._matchRank.$cond[0].$regexMatch).toEqual({
        input: "$name",
        regex: "^Alice\\.S$",
        options: "i",
      });
      expect(pipeline[2]).toEqual({
        $sort: { _matchRank: 1, _matchPosition: 1, username: 1, _id: 1 },
      });
      expect(pipeline[3]).toEqual({ $skip: 10 });
      expect(pipeline[4]).toEqual({ $limit: 10 });
      expect(pipeline[5]).toEqual({
        $project: { name: 1, username: 1, image: 1 },
      });

      expect(result).toEqual({
        results: mockUsers,
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });
    });
  });

  describe("searchUsersByUsername", () => {
    it("returns an empty paginated result without connecting when searchTerm is blank or only @", async () => {
      expect(await searchUsersByUsername("  @  ")).toEqual({
        results: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(userAggregateMock).not.toHaveBeenCalled();
    });

    it("strips leading @, excludes name matches via $nor, and paginates results", async () => {
      const mockUsers = [
        {
          _id: userId,
          name: "Rakesh",
          username: "dev_01",
          image: "https://img.clerk.com/dev.png",
        },
      ];
      userAggregateMock.mockResolvedValue(mockUsers);
      userCountDocumentsMock.mockResolvedValue(1);

      const result = await searchUsersByUsername("  @dev_01  ", 1, 20);

      const expectedRegex = { $regex: "dev_01", $options: "i" };
      const expectedFilter = {
        username: expectedRegex,
        $nor: [{ name: expectedRegex }],
      };

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(userCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);

      const pipeline = userAggregateMock.mock.calls[0][0];
      expect(pipeline[0]).toEqual({ $match: expectedFilter });
      expect(pipeline[1].$addFields._matchRank.$cond[0].$regexMatch).toEqual({
        input: "$username",
        regex: "^dev_01$",
        options: "i",
      });
      expect(pipeline[3]).toEqual({ $skip: 0 });
      expect(pipeline[4]).toEqual({ $limit: 20 });

      expect(result).toEqual({
        results: mockUsers,
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
    });
  });
});
