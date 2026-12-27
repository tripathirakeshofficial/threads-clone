import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  communityFindOneMock,
  communitySelectMock,
  communityLeanMock,
  memberFindMock,
  memberPopulateMock,
  memberSortMock,
  memberSkipMock,
  memberLimitMock,
  memberLeanMock,
  memberCountDocumentsMock,
  memberUpdateOneMock,
  memberDeleteOneMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  communityFindOneMock: vi.fn(),
  communitySelectMock: vi.fn(),
  communityLeanMock: vi.fn(),
  memberFindMock: vi.fn(),
  memberPopulateMock: vi.fn(),
  memberSortMock: vi.fn(),
  memberSkipMock: vi.fn(),
  memberLimitMock: vi.fn(),
  memberLeanMock: vi.fn(),
  memberCountDocumentsMock: vi.fn(),
  memberUpdateOneMock: vi.fn(),
  memberDeleteOneMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    findOne: communityFindOneMock,
  },
}));

vi.mock("@/database/models/community-member.model", () => ({
  default: {
    find: memberFindMock,
    countDocuments: memberCountDocumentsMock,
    updateOne: memberUpdateOneMock,
    deleteOne: memberDeleteOneMock,
  },
}));

import {
  approveCommunityRequest,
  getPendingCommunityRequests,
  rejectCommunityRequest,
} from "@/database/actions/community-request.actions";

describe("database/actions/community-request.actions", () => {
  const communityId = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const reviewerId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    communityFindOneMock.mockReturnValue({ select: communitySelectMock });
    communitySelectMock.mockReturnValue({ lean: communityLeanMock });

    memberFindMock.mockReturnValue({ populate: memberPopulateMock });
    memberPopulateMock.mockReturnValue({ sort: memberSortMock });
    memberSortMock.mockReturnValue({ skip: memberSkipMock });
    memberSkipMock.mockReturnValue({ limit: memberLimitMock });
    memberLimitMock.mockReturnValue({ lean: memberLeanMock });
  });

  describe("getPendingCommunityRequests", () => {
    it("queries paginated pending requests with populated applicant details", async () => {
      const mockRequests = [
        {
          _id: new Types.ObjectId(),
          communityId,
          userId: { _id: userId, name: "Alice", username: "alice", image: "" },
          role: "member",
          status: "pending",
        },
      ];
      memberLeanMock.mockResolvedValue(mockRequests);
      memberCountDocumentsMock.mockResolvedValue(25);

      const result = await getPendingCommunityRequests(communityId, 2, 10);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(memberFindMock).toHaveBeenCalledWith({
        communityId,
        status: "pending",
      });
      expect(memberPopulateMock).toHaveBeenCalledWith(
        "userId",
        "name username image",
      );
      expect(memberSortMock).toHaveBeenCalledWith({ requestedAt: 1, _id: 1 });
      expect(memberSkipMock).toHaveBeenCalledWith(10);
      expect(memberLimitMock).toHaveBeenCalledWith(10);
      expect(memberCountDocumentsMock).toHaveBeenCalledWith({
        communityId,
        status: "pending",
      });
      expect(result).toEqual({
        requests: mockRequests,
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });
    });

    it("normalizes non-finite, decimal, and out-of-range pagination values", async () => {
      memberLeanMock.mockResolvedValue([]);
      memberCountDocumentsMock.mockResolvedValue(0);

      const nonFinite = await getPendingCommunityRequests(
        communityId,
        Number.NaN,
        Number.POSITIVE_INFINITY,
      );
      expect(nonFinite).toEqual({
        requests: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });

      const clamped = await getPendingCommunityRequests(communityId, -2, 100);
      expect(memberSkipMock).toHaveBeenLastCalledWith(0);
      expect(memberLimitMock).toHaveBeenLastCalledWith(50);
      expect(clamped).toMatchObject({ page: 1, limit: 50 });
    });

    it("defaults non-finite page independently of limit", async () => {
      memberLeanMock.mockResolvedValue([]);
      memberCountDocumentsMock.mockResolvedValue(0);

      const result = await getPendingCommunityRequests(
        communityId,
        Number.NaN,
        5,
      );

      expect(memberSkipMock).toHaveBeenLastCalledWith(0);
      expect(memberLimitMock).toHaveBeenLastCalledWith(5);
      expect(result).toEqual({
        requests: [],
        total: 0,
        page: 1,
        limit: 5,
        totalPages: 0,
      });
    });
  });

  describe("approveCommunityRequest", () => {
    it("returns not-found when the community does not exist or is inactive", async () => {
      communityLeanMock.mockResolvedValue(null);

      const result = await approveCommunityRequest(
        communityId,
        userId,
        reviewerId,
      );

      expect(communityFindOneMock).toHaveBeenCalledWith({
        _id: communityId,
        status: "active",
      });
      expect(communitySelectMock).toHaveBeenCalledWith("_id");
      expect(memberUpdateOneMock).not.toHaveBeenCalled();
      expect(result).toEqual({ status: "not-found" });
    });

    it("returns not-pending when no pending membership record is modified", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId });
      memberUpdateOneMock.mockResolvedValue({ modifiedCount: 0 });

      const result = await approveCommunityRequest(
        communityId,
        userId,
        reviewerId,
      );

      expect(result).toEqual({ status: "not-pending" });
    });

    it("approves the pending request with default member role and records reviewer metadata", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId });
      memberUpdateOneMock.mockResolvedValue({ modifiedCount: 1 });

      const result = await approveCommunityRequest(
        communityId,
        userId,
        reviewerId,
      );

      expect(memberUpdateOneMock).toHaveBeenCalledWith(
        { communityId, userId, status: "pending" },
        {
          $set: {
            role: "member",
            status: "active",
            joinedAt: expect.any(Date),
            reviewedAt: expect.any(Date),
            reviewedBy: reviewerId,
          },
        },
      );
      expect(result).toEqual({ status: "approved" });
    });

    it("approves the pending request with an explicit role", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId });
      memberUpdateOneMock.mockResolvedValue({ modifiedCount: 1 });

      const result = await approveCommunityRequest(
        communityId,
        userId,
        reviewerId,
        "moderator",
      );

      expect(memberUpdateOneMock).toHaveBeenCalledWith(
        { communityId, userId, status: "pending" },
        {
          $set: {
            role: "moderator",
            status: "active",
            joinedAt: expect.any(Date),
            reviewedAt: expect.any(Date),
            reviewedBy: reviewerId,
          },
        },
      );
      expect(result).toEqual({ status: "approved" });
    });
  });

  describe("rejectCommunityRequest", () => {
    it("returns not-found when the community does not exist or is inactive", async () => {
      communityLeanMock.mockResolvedValue(null);

      const result = await rejectCommunityRequest(communityId, userId);

      expect(memberDeleteOneMock).not.toHaveBeenCalled();
      expect(result).toEqual({ status: "not-found" });
    });

    it("returns not-pending when no pending membership record is deleted", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId });
      memberDeleteOneMock.mockResolvedValue({ deletedCount: 0 });

      const result = await rejectCommunityRequest(communityId, userId);

      expect(result).toEqual({ status: "not-pending" });
    });

    it("deletes the pending request and returns rejected", async () => {
      communityLeanMock.mockResolvedValue({ _id: communityId });
      memberDeleteOneMock.mockResolvedValue({ deletedCount: 1 });

      const result = await rejectCommunityRequest(communityId, userId);

      expect(memberDeleteOneMock).toHaveBeenCalledWith({
        communityId,
        userId,
        status: "pending",
      });
      expect(result).toEqual({ status: "rejected" });
    });
  });
});
