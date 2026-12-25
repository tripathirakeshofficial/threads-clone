import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  threadAggregateMock,
  communityFindMock,
  selectMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  threadAggregateMock: vi.fn(),
  communityFindMock: vi.fn(),
  selectMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    find: communityFindMock,
  },
}));

vi.mock("@/database/models/thread.model", () => ({
  default: {
    aggregate: threadAggregateMock,
  },
}));

import {
  DEFAULT_HASHTAG_LIMIT,
  getTrendingHashtags,
  MAX_HASHTAG_LIMIT,
  MAX_HASHTAG_SEARCH_LENGTH,
  normalizeHashtagQuery,
  searchHashtags,
} from "@/database/actions/hashtag-search.actions";

describe("database/actions/hashtag-search.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    communityFindMock.mockReturnValue({ select: selectMock });
    selectMock.mockReturnValue({ lean: leanMock });
    leanMock.mockResolvedValue([]);
  });

  describe("normalizeHashtagQuery", () => {
    it("trims whitespace, removes a leading #, and lowercases", () => {
      expect(normalizeHashtagQuery("  #NextJS  ")).toBe("nextjs");
      expect(normalizeHashtagQuery("React_19")).toBe("react_19");
      expect(normalizeHashtagQuery("##double")).toBe("#double");
    });
  });

  describe("getTrendingHashtags", () => {
    it("aggregates hashtags across non-private threads and clamps limit", async () => {
      const trending = [
        { tag: "nextjs", count: 5 },
        { tag: "react", count: 3 },
      ];
      threadAggregateMock.mockResolvedValue(trending);

      const result = await getTrendingHashtags(5);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(communityFindMock).toHaveBeenCalledWith({ visibility: "private" });
      expect(selectMock).toHaveBeenCalledWith("_id");
      expect(threadAggregateMock).toHaveBeenCalledWith([
        {
          $match: {
            hashtags: { $exists: true, $ne: [] },
          },
        },
        { $unwind: "$hashtags" },
        {
          $group: {
            _id: "$hashtags",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 5 },
        {
          $project: {
            _id: 0,
            tag: "$_id",
            count: 1,
          },
        },
      ]);
      expect(result).toEqual(trending);
    });

    it("excludes private community ids when private communities exist", async () => {
      const privateCommunityId = new Types.ObjectId();
      leanMock.mockResolvedValueOnce([{ _id: privateCommunityId }]);
      threadAggregateMock.mockResolvedValueOnce([]);

      await getTrendingHashtags(5);

      expect(threadAggregateMock.mock.calls[0][0][0]).toEqual({
        $match: {
          hashtags: { $exists: true, $ne: [] },
          communityId: { $nin: [privateCommunityId] },
        },
      });
    });

    it("clamps limit between 1 and MAX_HASHTAG_LIMIT with default fallback", async () => {
      threadAggregateMock.mockResolvedValue([]);

      await getTrendingHashtags();
      expect(threadAggregateMock.mock.calls[0][0][4]).toEqual({
        $limit: DEFAULT_HASHTAG_LIMIT,
      });

      await getTrendingHashtags(999);
      expect(threadAggregateMock.mock.calls[1][0][4]).toEqual({
        $limit: MAX_HASHTAG_LIMIT,
      });

      await getTrendingHashtags(0);
      expect(threadAggregateMock.mock.calls[2][0][4]).toEqual({
        $limit: DEFAULT_HASHTAG_LIMIT,
      });

      await getTrendingHashtags(-2);
      expect(threadAggregateMock.mock.calls[3][0][4]).toEqual({
        $limit: 1,
      });
    });
  });

  describe("searchHashtags", () => {
    it("returns an empty array without connecting for invalid or out-of-range queries", async () => {
      expect(await searchHashtags("")).toEqual([]);
      expect(await searchHashtags("#ab")).toEqual([]);
      expect(await searchHashtags("bad-tag")).toEqual([]);
      expect(await searchHashtags("two words")).toEqual([]);
      expect(
        await searchHashtags("a".repeat(MAX_HASHTAG_SEARCH_LENGTH + 1)),
      ).toEqual([]);

      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(communityFindMock).not.toHaveBeenCalled();
      expect(threadAggregateMock).not.toHaveBeenCalled();
    });

    it("runs a non-private prefix aggregation sorted by count and tag name", async () => {
      const privateCommunityId = new Types.ObjectId();
      const mockSuggestions = [
        { tag: "nextjs", count: 5 },
        { tag: "nextauth", count: 2 },
      ];
      leanMock.mockResolvedValueOnce([{ _id: privateCommunityId }]);
      threadAggregateMock.mockResolvedValue(mockSuggestions);

      const result = await searchHashtags("  #Nex  ", 3);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(communityFindMock).toHaveBeenCalledWith({ visibility: "private" });
      expect(threadAggregateMock).toHaveBeenCalledWith([
        {
          $match: {
            hashtags: /^nex/,
            communityId: { $nin: [privateCommunityId] },
          },
        },
        { $unwind: "$hashtags" },
        { $match: { hashtags: /^nex/ } },
        {
          $group: {
            _id: "$hashtags",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 3 },
        {
          $project: {
            _id: 0,
            tag: "$_id",
            count: 1,
          },
        },
      ]);
      expect(result).toEqual(mockSuggestions);
    });

    it("clamps limit between 1 and MAX_HASHTAG_LIMIT with default fallback", async () => {
      threadAggregateMock.mockResolvedValue([]);

      await searchHashtags("react");
      expect(threadAggregateMock.mock.calls[0][0][5]).toEqual({
        $limit: DEFAULT_HASHTAG_LIMIT,
      });

      await searchHashtags("react", 99);
      expect(threadAggregateMock.mock.calls[1][0][5]).toEqual({
        $limit: MAX_HASHTAG_LIMIT,
      });

      await searchHashtags("react", 0);
      expect(threadAggregateMock.mock.calls[2][0][5]).toEqual({
        $limit: DEFAULT_HASHTAG_LIMIT,
      });

      await searchHashtags("react", -4);
      expect(threadAggregateMock.mock.calls[3][0][5]).toEqual({
        $limit: 1,
      });
    });
  });
});
