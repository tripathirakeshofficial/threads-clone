import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  communityFindOneMock,
  communitySelectMock,
  communityLeanMock,
  communityFindMock,
  communityFindSelectMock,
  communityFindSortMock,
  communityFindLeanMock,
  memberFindOneMock,
  memberSelectMock,
  memberLeanMock,
  memberFindMock,
  memberFindSelectMock,
  memberFindLeanMock,
  memberCreateMock,
  memberDeleteOneMock,
  memberAggregateMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  communityFindOneMock: vi.fn(),
  communitySelectMock: vi.fn(),
  communityLeanMock: vi.fn(),
  communityFindMock: vi.fn(),
  communityFindSelectMock: vi.fn(),
  communityFindSortMock: vi.fn(),
  communityFindLeanMock: vi.fn(),
  memberFindOneMock: vi.fn(),
  memberSelectMock: vi.fn(),
  memberLeanMock: vi.fn(),
  memberFindMock: vi.fn(),
  memberFindSelectMock: vi.fn(),
  memberFindLeanMock: vi.fn(),
  memberCreateMock: vi.fn(),
  memberDeleteOneMock: vi.fn(),
  memberAggregateMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    findOne: communityFindOneMock,
    find: communityFindMock,
  },
}));

vi.mock("@/database/models/community-member.model", () => ({
  default: {
    findOne: memberFindOneMock,
    find: memberFindMock,
    create: memberCreateMock,
    deleteOne: memberDeleteOneMock,
    aggregate: memberAggregateMock,
  },
}));

import {
  getActiveCommunityMembership,
  getCommunityMemberCount,
  getCommunityMembership,
  getJoinedCommunitiesByUserId,
  joinCommunity,
  leaveCommunity,
} from "@/database/actions/community-membership.actions";

describe("database/actions/community-membership.actions", () => {
  const communityId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const userId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    communityFindOneMock.mockReturnValue({ select: communitySelectMock });
    communitySelectMock.mockReturnValue({ lean: communityLeanMock });

    communityFindMock.mockReturnValue({ select: communityFindSelectMock });
    communityFindSelectMock.mockReturnValue({ sort: communityFindSortMock });
    communityFindSortMock.mockReturnValue({ lean: communityFindLeanMock });

    memberFindOneMock.mockReturnValue({
      select: memberSelectMock,
      lean: memberLeanMock,
    });
    memberSelectMock.mockReturnValue({ lean: memberLeanMock });

    memberFindMock.mockReturnValue({ select: memberFindSelectMock });
    memberFindSelectMock.mockReturnValue({ lean: memberFindLeanMock });
  });

  describe("joinCommunity", () => {
    it("returns not-found when the community does not exist", async () => {
      communityLeanMock.mockResolvedValue(null);

      const result = await joinCommunity(communityId, userId);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ status: "not-found" });
      expect(memberFindOneMock).not.toHaveBeenCalled();
    });

    it("returns owner when the user owns the community", async () => {
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "public",
      });

      const result = await joinCommunity(communityId, ownerId);

      expect(result).toEqual({ status: "owner" });
      expect(memberFindOneMock).not.toHaveBeenCalled();
    });

    it("returns existing membership status if already present", async () => {
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "private",
      });
      memberLeanMock.mockResolvedValue({ status: "pending" });

      const result = await joinCommunity(communityId, userId);

      expect(result).toEqual({ status: "pending" });
      expect(memberCreateMock).not.toHaveBeenCalled();
    });

    it("creates an active membership with joinedAt for public communities", async () => {
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "public",
      });
      memberLeanMock.mockResolvedValue(null);
      memberCreateMock.mockResolvedValue({});

      const result = await joinCommunity(communityId, userId);

      expect(memberCreateMock).toHaveBeenCalledWith({
        communityId,
        userId,
        role: "member",
        status: "active",
        requestedAt: expect.any(Date),
        joinedAt: expect.any(Date),
      });
      expect(result).toEqual({ status: "active" });
    });

    it("creates a pending membership without joinedAt for private communities", async () => {
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "private",
      });
      memberLeanMock.mockResolvedValue(null);
      memberCreateMock.mockResolvedValue({});

      const result = await joinCommunity(communityId, userId);

      expect(memberCreateMock).toHaveBeenCalledWith({
        communityId,
        userId,
        role: "member",
        status: "pending",
        requestedAt: expect.any(Date),
      });
      expect(result).toEqual({ status: "pending" });
    });

    it("recovers from concurrent duplicate-key (11000) errors by returning the created status", async () => {
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "public",
      });
      memberLeanMock
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ status: "active" });
      memberCreateMock.mockRejectedValue({ code: 11000 });

      const result = await joinCommunity(communityId, userId);

      expect(result).toEqual({ status: "active" });
    });

    it("rethrows duplicate-key (11000) errors when the membership record is still missing", async () => {
      const duplicateError = { code: 11000 };
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "public",
      });
      memberLeanMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      memberCreateMock.mockRejectedValueOnce(duplicateError);

      await expect(joinCommunity(communityId, userId)).rejects.toEqual(
        duplicateError,
      );
    });

    it("rethrows non-object or non-11000 errors from CommunityMember.create", async () => {
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "public",
      });
      memberLeanMock.mockResolvedValue(null);
      memberCreateMock.mockRejectedValueOnce("string-error");

      await expect(joinCommunity(communityId, userId)).rejects.toBe(
        "string-error",
      );

      memberCreateMock.mockRejectedValueOnce({ code: 12345 });

      await expect(joinCommunity(communityId, userId)).rejects.toEqual({
        code: 12345,
      });
    });

    it("rethrows unexpected create errors", async () => {
      communityLeanMock.mockResolvedValue({
        _id: communityId,
        ownerId,
        visibility: "public",
      });
      memberLeanMock.mockResolvedValue(null);
      memberCreateMock.mockRejectedValue(new Error("Write failed"));

      await expect(joinCommunity(communityId, userId)).rejects.toThrow(
        "Write failed",
      );
    });
  });

  describe("leaveCommunity", () => {
    it("returns not-found when the community does not exist", async () => {
      communityLeanMock.mockResolvedValue(null);

      expect(await leaveCommunity(communityId, userId)).toEqual({
        status: "not-found",
      });
      expect(memberDeleteOneMock).not.toHaveBeenCalled();
    });

    it("returns owner when the owner attempts to leave", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId, ownerId });

      expect(await leaveCommunity(communityId, ownerId)).toEqual({
        status: "owner",
      });
      expect(memberDeleteOneMock).not.toHaveBeenCalled();
    });

    it("returns not-member when no active membership is deleted", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId, ownerId });
      memberDeleteOneMock.mockResolvedValue({ deletedCount: 0 });

      expect(await leaveCommunity(communityId, userId)).toEqual({
        status: "not-member",
      });
    });

    it("deletes active membership and returns left", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId, ownerId });
      memberDeleteOneMock.mockResolvedValue({ deletedCount: 1 });

      const result = await leaveCommunity(communityId, userId);

      expect(memberDeleteOneMock).toHaveBeenCalledWith({
        communityId,
        userId,
        status: "active",
      });
      expect(result).toEqual({ status: "left" });
    });
  });

  describe("getActiveCommunityMembership", () => {
    it("queries for an active membership with lean()", async () => {
      const membership = { communityId, userId, status: "active" };
      memberLeanMock.mockResolvedValue(membership);

      const result = await getActiveCommunityMembership(communityId, userId);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(memberFindOneMock).toHaveBeenCalledWith({
        communityId,
        userId,
        status: "active",
      });
      expect(result).toEqual(membership);
    });
  });

  describe("getCommunityMembership", () => {
    it("queries for any membership status with lean()", async () => {
      const membership = { communityId, userId, status: "pending" };
      memberLeanMock.mockResolvedValue(membership);

      const result = await getCommunityMembership(communityId, userId);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(memberFindOneMock).toHaveBeenCalledWith({ communityId, userId });
      expect(result).toEqual(membership);
    });
  });

  describe("getCommunityMemberCount", () => {
    it("returns active member count plus 1 for the owner", async () => {
      memberAggregateMock.mockResolvedValue([{ total: 4 }]);

      const result = await getCommunityMemberCount(communityId);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(memberAggregateMock).toHaveBeenCalledWith([
        { $match: { communityId, status: "active" } },
        { $count: "total" },
      ]);
      expect(result).toBe(5);
    });

    it("returns 1 when there are no additional active members", async () => {
      memberAggregateMock.mockResolvedValue([]);

      expect(await getCommunityMemberCount(communityId)).toBe(1);
    });

    it("returns 1 when aggregation total is 0", async () => {
      memberAggregateMock.mockResolvedValue([{ total: 0 }]);

      expect(await getCommunityMemberCount(communityId)).toBe(1);
    });
  });

  describe("getJoinedCommunitiesByUserId", () => {
    it("returns active communities the user owns or is an active member of", async () => {
      const joinedCommunityId = new Types.ObjectId();
      const ownedCommunityId = new Types.ObjectId();

      memberFindLeanMock.mockResolvedValue([
        { communityId: joinedCommunityId },
      ]);
      communityFindLeanMock.mockResolvedValue([
        { _id: ownedCommunityId, publicId: "ai-nerds", name: "AI NERDS" },
        {
          _id: joinedCommunityId,
          publicId: "cricket",
          name: "Indian Cricket Community",
        },
      ]);

      const result = await getJoinedCommunitiesByUserId(userId);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(memberFindMock).toHaveBeenCalledWith({
        userId,
        status: "active",
      });
      expect(memberFindSelectMock).toHaveBeenCalledWith("communityId");
      expect(communityFindMock).toHaveBeenCalledWith({
        status: "active",
        $or: [{ ownerId: userId }, { _id: { $in: [joinedCommunityId] } }],
      });
      expect(communityFindSelectMock).toHaveBeenCalledWith("_id publicId name");
      expect(communityFindSortMock).toHaveBeenCalledWith({ name: 1 });
      expect(result).toEqual([
        {
          id: String(ownedCommunityId),
          publicId: "ai-nerds",
          name: "AI NERDS",
        },
        {
          id: String(joinedCommunityId),
          publicId: "cricket",
          name: "Indian Cricket Community",
        },
      ]);
    });

    it("queries only owned communities when the user has no active memberships", async () => {
      const ownedCommunityId = new Types.ObjectId();

      memberFindLeanMock.mockResolvedValue([]);
      communityFindLeanMock.mockResolvedValue([
        { _id: ownedCommunityId, publicId: "devs", name: "Developers" },
      ]);

      const result = await getJoinedCommunitiesByUserId(userId);

      expect(communityFindMock).toHaveBeenCalledWith({
        status: "active",
        $or: [{ ownerId: userId }],
      });
      expect(result).toEqual([
        {
          id: String(ownedCommunityId),
          publicId: "devs",
          name: "Developers",
        },
      ]);
    });
  });
});
