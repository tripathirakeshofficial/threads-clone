import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  getCommunityMemberCountsMock,
  communityCreateMock,
  communityFindOneMock,
  communityFindOneAndUpdateMock,
  communityFindMock,
  communityCountDocumentsMock,
  sortMock,
  populateMock,
  skipMock,
  limitMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  getCommunityMemberCountsMock: vi.fn(),
  communityCreateMock: vi.fn(),
  communityFindOneMock: vi.fn(),
  communityFindOneAndUpdateMock: vi.fn(),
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

vi.mock("@/database/actions/community-discovery.actions", () => ({
  getCommunityMemberCounts: getCommunityMemberCountsMock,
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    create: communityCreateMock,
    findOne: communityFindOneMock,
    findOneAndUpdate: communityFindOneAndUpdateMock,
    find: communityFindMock,
    countDocuments: communityCountDocumentsMock,
  },
}));

import {
  createCommunity,
  getCommunityById,
  getCommunityByPublicId,
  getExploreCommunities,
  updateCommunity,
} from "@/database/actions/community.actions";

describe("database/actions/community.actions", () => {
  const ownerId = new Types.ObjectId();
  const communityId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    communityFindOneMock.mockReturnValue({ populate: populateMock });
    communityFindOneAndUpdateMock.mockReturnValue({ populate: populateMock });
    populateMock.mockReturnValue({ skip: skipMock, lean: leanMock });

    communityFindMock.mockReturnValue({ sort: sortMock });
    sortMock.mockReturnValue({ populate: populateMock });
    skipMock.mockReturnValue({ limit: limitMock });
    limitMock.mockReturnValue({ lean: leanMock });
  });

  describe("createCommunity", () => {
    it("creates a community with default optional fields and a generated publicId", async () => {
      const created = { _id: communityId, name: "TS Devs" };
      communityCreateMock.mockResolvedValue(created);

      const result = await createCommunity({
        name: "TS Devs",
        visibility: "public",
        ownerId,
      });

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(communityCreateMock).toHaveBeenCalledWith({
        publicId: expect.any(String),
        name: "TS Devs",
        description: "",
        image: "",
        rules: [],
        visibility: "public",
        ownerId,
      });
      expect(result).toEqual(created);
    });

    it("retries on publicId duplicate-key (11000) errors up to 3 attempts", async () => {
      const duplicateError = { code: 11000, keyPattern: { publicId: 1 } };
      const created = { _id: communityId, name: "TS Devs" };

      communityCreateMock
        .mockRejectedValueOnce(duplicateError)
        .mockRejectedValueOnce(duplicateError)
        .mockResolvedValueOnce(created);

      const result = await createCommunity({
        name: "TS Devs",
        visibility: "private",
        ownerId,
      });

      expect(communityCreateMock).toHaveBeenCalledTimes(3);
      expect(result).toEqual(created);
    });

    it("throws after exhausting 3 publicId duplicate-key attempts", async () => {
      const duplicateError = { code: 11000, keyPattern: { publicId: 1 } };
      communityCreateMock.mockRejectedValue(duplicateError);

      await expect(
        createCommunity({ name: "TS Devs", visibility: "public", ownerId }),
      ).rejects.toEqual(duplicateError);

      expect(communityCreateMock).toHaveBeenCalledTimes(3);
    });

    it("throws immediately on non-publicId errors without retrying", async () => {
      const otherError = new Error("Validation failed");
      communityCreateMock.mockRejectedValue(otherError);

      await expect(
        createCommunity({ name: "TS Devs", visibility: "public", ownerId }),
      ).rejects.toThrow("Validation failed");

      expect(communityCreateMock).toHaveBeenCalledTimes(1);
    });

    it.each([null, "boom"])(
      "throws immediately on non-object error %j without retrying",
      async (thrownError) => {
        communityCreateMock.mockRejectedValueOnce(thrownError);

        await expect(
          createCommunity({ name: "TS Devs", visibility: "public", ownerId }),
        ).rejects.toBe(thrownError);

        expect(communityCreateMock).toHaveBeenCalledTimes(1);
      },
    );

    it("throws immediately on 11000 duplicate-key errors for unrelated fields", async () => {
      const duplicateNameError = { code: 11000, keyPattern: { name: 1 } };
      communityCreateMock.mockRejectedValueOnce(duplicateNameError);

      await expect(
        createCommunity({ name: "TS Devs", visibility: "public", ownerId }),
      ).rejects.toEqual(duplicateNameError);

      expect(communityCreateMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("getCommunityByPublicId", () => {
    it("queries active community by publicId and populates owner", async () => {
      const community = { _id: communityId, publicId: "ts-devs" };
      leanMock.mockResolvedValue(community);

      const result = await getCommunityByPublicId("ts-devs");

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(communityFindOneMock).toHaveBeenCalledWith({
        publicId: "ts-devs",
        status: "active",
      });
      expect(populateMock).toHaveBeenCalledWith(
        "ownerId",
        "name username image",
      );
      expect(result).toEqual(community);
    });
  });

  describe("getCommunityById", () => {
    it("queries active community by _id and populates owner", async () => {
      const community = { _id: communityId, publicId: "ts-devs" };
      leanMock.mockResolvedValue(community);

      const result = await getCommunityById(communityId);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(communityFindOneMock).toHaveBeenCalledWith({
        _id: communityId,
        status: "active",
      });
      expect(populateMock).toHaveBeenCalledWith(
        "ownerId",
        "name username image",
      );
      expect(result).toEqual(community);
    });
  });

  describe("updateCommunity", () => {
    it("updates an active community with validators enabled and populates owner", async () => {
      const updated = { _id: communityId, name: "Updated Name" };
      leanMock.mockResolvedValue(updated);

      const result = await updateCommunity(communityId, {
        name: "Updated Name",
        visibility: "private",
      });

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(communityFindOneAndUpdateMock).toHaveBeenCalledWith(
        { _id: communityId, status: "active" },
        { $set: { name: "Updated Name", visibility: "private" } },
        { new: true, runValidators: true },
      );
      expect(populateMock).toHaveBeenCalledWith(
        "ownerId",
        "name username image",
      );
      expect(result).toEqual(updated);
    });
  });

  describe("getExploreCommunities", () => {
    it("escapes regex search terms, paginates, and hydrates member counts", async () => {
      const secondId = new Types.ObjectId();
      const communities = [
        { _id: communityId, name: "C++ Devs" },
        { _id: secondId, name: "Rust Devs" },
      ];
      leanMock.mockResolvedValue(communities);
      communityCountDocumentsMock.mockResolvedValue(15);
      getCommunityMemberCountsMock.mockResolvedValue({
        [communityId.toString()]: 8,
      });

      const result = await getExploreCommunities(2, 10, "  C++ (dev)  ");

      const expectedFilter = {
        status: "active",
        $or: [
          { name: { $regex: "C\\+\\+ \\(dev\\)", $options: "i" } },
          { description: { $regex: "C\\+\\+ \\(dev\\)", $options: "i" } },
        ],
      };

      expect(communityFindMock).toHaveBeenCalledWith(expectedFilter);
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
      expect(populateMock).toHaveBeenCalledWith(
        "ownerId",
        "name username image",
      );
      expect(skipMock).toHaveBeenCalledWith(10);
      expect(limitMock).toHaveBeenCalledWith(10);
      expect(communityCountDocumentsMock).toHaveBeenCalledWith(expectedFilter);
      expect(getCommunityMemberCountsMock).toHaveBeenCalledWith(communities);
      expect(result).toEqual({
        communities: [
          { _id: communityId, name: "C++ Devs", memberCount: 8 },
          { _id: secondId, name: "Rust Devs", memberCount: 1 },
        ],
        total: 15,
        page: 2,
        limit: 10,
        totalPages: 2,
      });
    });

    it("defaults limit to 12 when limit is not finite", async () => {
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);
      getCommunityMemberCountsMock.mockResolvedValue({});

      const result = await getExploreCommunities(1, Number.NaN, "");

      expect(limitMock).toHaveBeenCalledWith(12);
      expect(result).toEqual({
        communities: [],
        total: 0,
        page: 1,
        limit: 12,
        totalPages: 0,
      });
    });

    it("normalizes invalid pagination values and omits $or when searchTerm is blank", async () => {
      leanMock.mockResolvedValue([]);
      communityCountDocumentsMock.mockResolvedValue(0);
      getCommunityMemberCountsMock.mockResolvedValue({});

      const result = await getExploreCommunities(Number.NaN, 99, "   ");

      expect(communityFindMock).toHaveBeenCalledWith({ status: "active" });
      expect(skipMock).toHaveBeenCalledWith(0);
      expect(limitMock).toHaveBeenCalledWith(50);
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
