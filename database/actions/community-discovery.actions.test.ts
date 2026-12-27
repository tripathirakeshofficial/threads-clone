import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  memberAggregateMock,
  memberDistinctMock,
  communityFindMock,
  communityCountDocumentsMock,
  sortMock,
  populateMock,
  skipMock,
  limitMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  memberAggregateMock: vi.fn(),
  memberDistinctMock: vi.fn(),
  communityFindMock: vi.fn(),
  communityCountDocumentsMock: vi.fn(),
  sortMock: vi.fn(),
  populateMock: vi.fn(),
  skipMock: vi.fn(),
  limitMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/community-member.model", () => ({
  default: {
    aggregate: memberAggregateMock,
    distinct: memberDistinctMock,
  },
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    find: communityFindMock,
    countDocuments: communityCountDocumentsMock,
  },
}));

import {
  getCommunityMemberCounts,
  getExploreCommunities,
  getJoinedCommunities,
  getSuggestedCommunities,
} from "@/database/actions/community-discovery.actions";

describe("database/actions/community-discovery.actions", () => {
  const userId = new Types.ObjectId();
  const communityId1 = new Types.ObjectId();
  const communityId2 = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    const queryChain = {
      sort: sortMock,
      populate: populateMock,
      skip: skipMock,
      limit: limitMock,
      lean: leanMock,
    };

    communityFindMock.mockReturnValue(queryChain);
    sortMock.mockReturnValue(queryChain);
    populateMock.mockReturnValue(queryChain);
    skipMock.mockReturnValue(queryChain);
    limitMock.mockReturnValue(queryChain);
  });

  describe("getCommunityMemberCounts", () => {
    it("returns an empty object without aggregating when communities is empty", async () => {
      const result = await getCommunityMemberCounts([]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(memberAggregateMock).not.toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it("adds active member totals to the base owner count of 1", async () => {
      memberAggregateMock.mockResolvedValue([{ _id: communityId1, total: 4 }]);

      const result = await getCommunityMemberCounts([
        { _id: communityId1 },
        { _id: communityId2 },
      ]);

      expect(memberAggregateMock).toHaveBeenCalledWith([
        {
          $match: {
            communityId: { $in: [communityId1, communityId2] },
            status: "active",
          },
        },
        {
          $group: {
            _id: "$communityId",
            total: { $sum: 1 },
          },
        },
      ]);
      expect(result).toEqual({
        [communityId1.toString()]: 5,
        [communityId2.toString()]: 1,
      });
    });

    it("falls back to base count 1 if aggregation returns an unexpected community id", async () => {
      const unexpectedId = new Types.ObjectId();
      memberAggregateMock.mockResolvedValueOnce([
        { _id: communityId1, total: 4 },
        { _id: unexpectedId, total: 2 },
      ]);

      const result = await getCommunityMemberCounts([{ _id: communityId1 }]);

      expect(result).toEqual({
        [communityId1.toString()]: 5,
        [unexpectedId.toString()]: 3,
      });
    });
  });

  describe("getExploreCommunities", () => {
    it("returns all active communities with search filtering and hydrated member counts", async () => {
      leanMock.mockResolvedValue([
        { _id: communityId1, publicId: "pub_1", name: "AI Nerds" },
        { _id: communityId2, publicId: "pub_2", name: "Cricket" },
      ]);
      communityCountDocumentsMock.mockResolvedValue(2);
      memberAggregateMock.mockResolvedValue([{ _id: communityId1, total: 2 }]);

      const result = await getExploreCommunities(1, 5, "  AI  ");

      const expectedFilter = {
        status: "active",
        $or: [
          { name: { $regex: "AI", $options: "i" } },
          { description: { $regex: "AI", $options: "i" } },
        ],
      };

      expect(communityFindMock).toHaveBeenCalledWith(expectedFilter);
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
      expect(populateMock).toHaveBeenCalledWith(
        "ownerId",
        "name username image",
      );
      expect(communityCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);
      expect(result).toEqual({
        communities: [
          {
            _id: communityId1,
            publicId: "pub_1",
            name: "AI Nerds",
            memberCount: 3,
          },
          {
            _id: communityId2,
            publicId: "pub_2",
            name: "Cricket",
            memberCount: 1,
          },
        ],
        total: 2,
        page: 1,
        limit: 5,
        totalPages: 1,
      });
    });

    it("breaks memberCount ties by createdAt descending and then _id descending", async () => {
      const idLow = new Types.ObjectId("000000000000000000000001");
      const idHigh = new Types.ObjectId("000000000000000000000002");
      const idNoDate = new Types.ObjectId("000000000000000000000003");
      const sameDate = new Date("2026-12-01T00:00:00.000Z");

      leanMock.mockResolvedValueOnce([
        { _id: idLow, name: "Low", createdAt: sameDate },
        { _id: idHigh, name: "High", createdAt: sameDate },
        { _id: idNoDate, name: "NoDate" },
      ]);
      communityCountDocumentsMock.mockResolvedValueOnce(3);
      memberAggregateMock.mockResolvedValueOnce([]);

      const result = await getExploreCommunities(1, 10);

      expect(result.communities.map((c) => c.name)).toEqual([
        "High",
        "Low",
        "NoDate",
      ]);
    });

    it("normalizes invalid pagination values and defaults when omitted", async () => {
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);

      const result = await getExploreCommunities(0, 999);

      expect(communityFindMock).toHaveBeenCalledWith({ status: "active" });
      expect(result).toEqual({
        communities: [],
        total: 0,
        page: 1,
        limit: 50,
        totalPages: 0,
      });
    });

    it("defaults non-finite page and limit values", async () => {
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);

      const result = await getExploreCommunities(Number.NaN, Number.NaN, "");

      expect(result.page).toBe(1);
      expect(result.limit).toBe(12);
    });
  });

  describe("getJoinedCommunities", () => {
    it("queries owned and actively joined communities with escaped search filter and member counts", async () => {
      memberDistinctMock.mockResolvedValue([communityId1]);
      leanMock.mockResolvedValue([
        { _id: communityId1, name: "C++ Club" },
        { _id: communityId2, name: "My Own Club" },
      ]);
      communityCountDocumentsMock.mockResolvedValue(14);
      memberAggregateMock.mockResolvedValue([{ _id: communityId1, total: 2 }]);

      const result = await getJoinedCommunities(userId, 1, 10, "  C++  ");

      const expectedFilter = {
        status: "active",
        $and: [
          {
            $or: [{ _id: { $in: [communityId1] } }, { ownerId: userId }],
          },
          {
            $or: [
              { name: { $regex: "C\\+\\+", $options: "i" } },
              { description: { $regex: "C\\+\\+", $options: "i" } },
            ],
          },
        ],
      };

      expect(memberDistinctMock).toHaveBeenCalledWith("communityId", {
        userId,
        status: "active",
      });
      expect(communityFindMock).toHaveBeenCalledWith(expectedFilter);
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
      expect(populateMock).toHaveBeenCalledWith(
        "ownerId",
        "name username image",
      );
      expect(communityCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);
      expect(result).toEqual({
        communities: [
          { _id: communityId1, name: "C++ Club", memberCount: 3 },
          { _id: communityId2, name: "My Own Club", memberCount: 1 },
        ],
        total: 14,
        page: 1,
        limit: 10,
        totalPages: 2,
      });
    });

    it("omits search filter when blank and normalizes invalid pagination", async () => {
      memberDistinctMock.mockResolvedValue([]);
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);

      const result = await getJoinedCommunities(userId, Number.NaN, 100, "   ");

      expect(communityFindMock).toHaveBeenCalledWith({
        status: "active",
        $and: [{ $or: [{ _id: { $in: [] } }, { ownerId: userId }] }],
      });
      expect(result).toEqual({
        communities: [],
        total: 0,
        page: 1,
        limit: 50,
        totalPages: 0,
      });
    });

    it("defaults limit to 12 when limit is not finite", async () => {
      memberDistinctMock.mockResolvedValue([]);
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);

      const result = await getJoinedCommunities(userId, 1, Number.NaN, "");

      expect(result).toEqual({
        communities: [],
        total: 0,
        page: 1,
        limit: 12,
        totalPages: 0,
      });
    });
  });

  describe("getSuggestedCommunities", () => {
    it("excludes owned and interacted communities and hydrates member counts", async () => {
      memberDistinctMock.mockResolvedValue([communityId1]);
      leanMock.mockResolvedValue([{ _id: communityId2, name: "Next.js" }]);
      communityCountDocumentsMock.mockResolvedValue(1);
      memberAggregateMock.mockResolvedValue([{ _id: communityId2, total: 9 }]);

      const result = await getSuggestedCommunities(userId, 1, 12, "next.js");

      const expectedFilter = {
        status: "active",
        ownerId: { $ne: userId },
        _id: { $nin: [communityId1] },
        $or: [
          { name: { $regex: "next\\.js", $options: "i" } },
          { description: { $regex: "next\\.js", $options: "i" } },
        ],
      };

      expect(memberDistinctMock).toHaveBeenCalledWith("communityId", {
        userId,
      });
      expect(communityFindMock).toHaveBeenCalledWith(expectedFilter);
      expect(communityCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);
      expect(result).toEqual({
        communities: [{ _id: communityId2, name: "Next.js", memberCount: 10 }],
        total: 1,
        page: 1,
        limit: 12,
        totalPages: 1,
      });
    });

    it("normalizes invalid pagination values when searchTerm is omitted", async () => {
      memberDistinctMock.mockResolvedValue([]);
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);

      const result = await getSuggestedCommunities(userId, 0, Number.NaN);

      expect(communityFindMock).toHaveBeenCalledWith({
        status: "active",
        ownerId: { $ne: userId },
        _id: { $nin: [] },
      });
      expect(result).toEqual({
        communities: [],
        total: 0,
        page: 1,
        limit: 12,
        totalPages: 0,
      });
    });

    it("defaults page to 1 when page is not finite and clamps large limits", async () => {
      memberDistinctMock.mockResolvedValue([]);
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);

      const result = await getSuggestedCommunities(userId, Number.NaN, 100);

      expect(result).toEqual({
        communities: [],
        total: 0,
        page: 1,
        limit: 50,
        totalPages: 0,
      });
    });
  });
});
