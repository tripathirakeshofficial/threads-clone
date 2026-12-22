import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  threadFindMock,
  threadCountDocumentsMock,
  threadAggregateMock,
  sortMock,
  populateMock,
  selectMock,
  skipMock,
  limitMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  threadFindMock: vi.fn(),
  threadCountDocumentsMock: vi.fn(),
  threadAggregateMock: vi.fn(),
  sortMock: vi.fn(),
  populateMock: vi.fn(),
  selectMock: vi.fn(),
  skipMock: vi.fn(),
  limitMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/thread.model", () => ({
  default: {
    find: threadFindMock,
    countDocuments: threadCountDocumentsMock,
    aggregate: threadAggregateMock,
  },
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    collection: { name: "users" },
  },
}));

import {
  searchThreads,
  searchThreadsByRelevance,
} from "@/database/actions/thread-search.actions";

describe("database/actions/thread-search.actions", () => {
  const threadId = new Types.ObjectId();
  const authorId = new Types.ObjectId();
  const createdAt = new Date("2026-12-20T12:00:00.000Z");

  const mockThread = {
    _id: threadId,
    publicId: "pub_123",
    text: "Learning C++ & Next.js",
    createdAt,
    author: {
      _id: authorId,
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    threadFindMock.mockReturnValue({ sort: sortMock });
    sortMock.mockReturnValue({ populate: populateMock });
    populateMock.mockReturnValue({ select: selectMock });
    selectMock.mockReturnValue({ skip: skipMock });
    skipMock.mockReturnValue({ limit: limitMock });
    limitMock.mockReturnValue({ lean: leanMock });
  });

  describe("searchThreads", () => {
    it("returns an empty paginated result without connecting when searchTerm is blank", async () => {
      const result = await searchThreads("   ", 2, 10);

      expect(result).toEqual({
        results: [],
        total: 0,
        page: 2,
        limit: 10,
        totalPages: 0,
      });
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(threadFindMock).not.toHaveBeenCalled();
    });

    it("escapes regex characters, queries global top-level threads newest first, and paginates", async () => {
      leanMock.mockResolvedValue([mockThread]);
      threadCountDocumentsMock.mockResolvedValue(25);

      const result = await searchThreads("  C++ (next.js)  ", 2, 10);

      const expectedFilter = {
        parentId: null,
        communityId: null,
        text: { $regex: "C\\+\\+ \\(next\\.js\\)", $options: "i" },
      };

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(threadFindMock).toHaveBeenCalledWith(expectedFilter);
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
      expect(populateMock).toHaveBeenCalledWith(
        "author",
        "name username image",
      );
      expect(selectMock).toHaveBeenCalledWith("publicId text createdAt author");
      expect(skipMock).toHaveBeenCalledWith(10);
      expect(limitMock).toHaveBeenCalledWith(10);
      expect(threadCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);
      expect(result).toEqual({
        results: [mockThread],
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });
    });

    it("queries the indexed hashtags field for #hashtag searches", async () => {
      leanMock.mockResolvedValue([mockThread]);
      threadCountDocumentsMock.mockResolvedValue(1);

      const result = await searchThreads("  #NextJS  ", 1, 10);

      const expectedFilter = {
        parentId: null,
        communityId: null,
        hashtags: "nextjs",
      };

      expect(threadFindMock).toHaveBeenCalledWith(expectedFilter);
      expect(threadCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);
      expect(result).toEqual({
        results: [mockThread],
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
    });
  });

  describe("searchThreadsByRelevance", () => {
    it("returns an empty paginated result without connecting when searchTerm is blank", async () => {
      const result = await searchThreadsByRelevance("   ", 1, 20);

      expect(result).toEqual({
        results: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(threadAggregateMock).not.toHaveBeenCalled();
    });

    it("runs relevance-ranked aggregation with author lookup and facet pagination", async () => {
      threadAggregateMock.mockResolvedValue([
        {
          results: [mockThread],
          total: [{ count: 15 }],
        },
      ]);

      const result = await searchThreadsByRelevance("  C++  ", 2, 10);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);

      const pipeline = threadAggregateMock.mock.calls[0][0];
      expect(pipeline[0]).toEqual({
        $match: {
          parentId: null,
          communityId: null,
          text: { $regex: "C\\+\\+", $options: "i" },
        },
      });
      expect(pipeline[1].$addFields._matchRank.$cond[0].$regexMatch).toEqual({
        input: "$text",
        regex: "^C\\+\\+$",
        options: "i",
      });
      expect(pipeline[2]).toEqual({
        $lookup: {
          from: "users",
          localField: "author",
          foreignField: "_id",
          as: "author",
        },
      });
      expect(pipeline[3]).toEqual({ $unwind: "$author" });
      expect(pipeline[4]).toEqual({
        $facet: {
          results: [
            {
              $sort: {
                _matchRank: 1,
                _matchPosition: 1,
                createdAt: -1,
                publicId: 1,
              },
            },
            { $skip: 10 },
            { $limit: 10 },
            {
              $project: {
                _id: 1,
                publicId: 1,
                text: 1,
                createdAt: 1,
                author: {
                  _id: "$author._id",
                  name: "$author.name",
                  username: "$author.username",
                  image: "$author.image",
                },
              },
            },
          ],
          total: [{ $count: "count" }],
        },
      });

      expect(result).toEqual({
        results: [mockThread],
        total: 15,
        page: 2,
        limit: 10,
        totalPages: 2,
      });
    });

    it("matches hashtags directly and sorts newest-first without regex relevance stages", async () => {
      threadAggregateMock.mockResolvedValue([
        {
          results: [mockThread],
          total: [{ count: 1 }],
        },
      ]);

      const result = await searchThreadsByRelevance("#React", 1, 10);

      const pipeline = threadAggregateMock.mock.calls[0][0];
      expect(pipeline[0]).toEqual({
        $match: {
          parentId: null,
          communityId: null,
          hashtags: "react",
        },
      });
      expect(pipeline[1]).toEqual({
        $lookup: {
          from: "users",
          localField: "author",
          foreignField: "_id",
          as: "author",
        },
      });
      expect(pipeline[2]).toEqual({ $unwind: "$author" });
      expect(pipeline[3].$facet.results[0]).toEqual({
        $sort: { createdAt: -1, publicId: 1 },
      });
      expect(result).toEqual({
        results: [mockThread],
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
    });

    it("handles empty aggregation results gracefully", async () => {
      threadAggregateMock.mockResolvedValue([]);

      const result = await searchThreadsByRelevance("react");

      expect(result).toEqual({
        results: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
    });
  });
});
