import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  conversationUpdateOneMock,
  followCountDocumentsMock,
  followFindOneMock,
  followDeleteOneMock,
  followCreateMock,
  followFindOneAndUpdateMock,
  followUpdateManyMock,
  followFindMock,
  userFindByIdMock,
  userFindByIdAndUpdateMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  conversationUpdateOneMock: vi.fn(),
  followCountDocumentsMock: vi.fn(),
  followFindOneMock: vi.fn(),
  followDeleteOneMock: vi.fn(),
  followCreateMock: vi.fn(),
  followFindOneAndUpdateMock: vi.fn(),
  followUpdateManyMock: vi.fn(),
  followFindMock: vi.fn(),
  userFindByIdMock: vi.fn(),
  userFindByIdAndUpdateMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/conversation.model", () => ({
  default: {
    updateOne: conversationUpdateOneMock,
  },
}));

vi.mock("@/database/models/follow.model", () => ({
  default: {
    countDocuments: followCountDocumentsMock,
    findOne: followFindOneMock,
    deleteOne: followDeleteOneMock,
    create: followCreateMock,
    findOneAndUpdate: followFindOneAndUpdateMock,
    updateMany: followUpdateManyMock,
    find: followFindMock,
  },
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findById: userFindByIdMock,
    findByIdAndUpdate: userFindByIdAndUpdateMock,
  },
}));

import {
  approveAllPendingRequests,
  getFollowersList,
  getFollowingList,
  getFollowState,
  getFollowStatuses,
  getPendingFollowRequests,
  respondToFollowRequest,
  toggleFollow,
  updateUserPrivacy,
} from "@/database/actions/follow.actions";

const USER_A = "507f1f77bcf86cd799439011";
const USER_B = "507f1f77bcf86cd799439012";
const USER_C = "507f1f77bcf86cd799439013";

describe("database/actions/follow.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    conversationUpdateOneMock.mockResolvedValue({ modifiedCount: 0 });
  });

  describe("getFollowState", () => {
    it("returns counts and status none for guest viewers", async () => {
      followCountDocumentsMock
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(4);

      const result = await getFollowState(null, USER_B);

      expect(result).toEqual({
        status: "none",
        followersCount: 10,
        followingCount: 4,
        pendingRequestsCount: 0,
      });
      expect(followFindOneMock).not.toHaveBeenCalled();
    });

    it("returns existing edge status for signed-in non-owner", async () => {
      followCountDocumentsMock
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(2);
      followFindOneMock.mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({
          lean: vi.fn().mockResolvedValueOnce({ status: "pending" }),
        }),
      });

      const result = await getFollowState(USER_A, USER_B);

      expect(result).toEqual({
        status: "pending",
        followersCount: 5,
        followingCount: 2,
        pendingRequestsCount: 0,
      });
    });

    it("returns pendingRequestsCount for the profile owner", async () => {
      followCountDocumentsMock
        .mockResolvedValueOnce(8)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(2);

      const result = await getFollowState(USER_A, USER_A);

      expect(result).toEqual({
        status: "none",
        followersCount: 8,
        followingCount: 3,
        pendingRequestsCount: 2,
      });
      expect(followFindOneMock).not.toHaveBeenCalled();
    });
  });

  describe("getFollowStatuses", () => {
    it("returns empty map for guests or when no valid targets remain", async () => {
      expect(await getFollowStatuses(null, [USER_B])).toEqual({});
      expect(await getFollowStatuses(USER_A, [])).toEqual({});
      expect(await getFollowStatuses(USER_A, ["", USER_A])).toEqual({});
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
    });

    it("deduplicates targets, defaults missing edges to none, and maps active/pending edges", async () => {
      followFindMock.mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({
          lean: vi.fn().mockResolvedValueOnce([
            {
              following: new mongoose.Types.ObjectId(USER_B),
              status: "active",
            },
          ]),
        }),
      });

      const result = await getFollowStatuses(USER_A, [
        USER_A,
        USER_B,
        USER_B,
        USER_C,
      ]);

      expect(result).toEqual({
        [USER_B]: "active",
        [USER_C]: "none",
      });
    });
  });

  describe("toggleFollow", () => {
    it("throws when attempting to follow yourself", async () => {
      await expect(toggleFollow(USER_A, USER_A)).rejects.toThrow(
        "You cannot follow yourself.",
      );
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
    });

    it("deletes existing edge and returns status none", async () => {
      followFindOneMock.mockResolvedValueOnce({ _id: "edge_1" });
      followDeleteOneMock.mockResolvedValueOnce({ deletedCount: 1 });

      const result = await toggleFollow(USER_A, USER_B);

      expect(followDeleteOneMock).toHaveBeenCalledWith({ _id: "edge_1" });
      expect(result).toEqual({ status: "none" });
    });

    it("throws when target user does not exist", async () => {
      followFindOneMock.mockResolvedValueOnce(null);
      userFindByIdMock.mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({
          lean: vi.fn().mockResolvedValueOnce(null),
        }),
      });

      await expect(toggleFollow(USER_A, USER_B)).rejects.toThrow(
        "Target user not found.",
      );
    });

    it("creates an active follow for a public user and pending for a private user", async () => {
      followFindOneMock.mockResolvedValueOnce(null);
      userFindByIdMock.mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({
          lean: vi.fn().mockResolvedValueOnce({ isPrivate: false }),
        }),
      });

      const publicResult = await toggleFollow(USER_A, USER_B);
      expect(publicResult).toEqual({ status: "active" });
      expect(followCreateMock).toHaveBeenLastCalledWith({
        follower: new mongoose.Types.ObjectId(USER_A),
        following: new mongoose.Types.ObjectId(USER_B),
        status: "active",
      });

      followFindOneMock.mockResolvedValueOnce(null);
      userFindByIdMock.mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({
          lean: vi.fn().mockResolvedValueOnce({ isPrivate: true }),
        }),
      });

      const privateResult = await toggleFollow(USER_A, USER_B);
      expect(privateResult).toEqual({ status: "pending" });
    });
  });

  describe("respondToFollowRequest", () => {
    it("approves a pending request, promotes any pending DM, and reports whether it existed", async () => {
      followFindOneAndUpdateMock
        .mockResolvedValueOnce({ _id: "edge_1" })
        .mockResolvedValueOnce(null);

      expect(await respondToFollowRequest(USER_A, USER_B, "approve")).toEqual({
        ok: true,
      });
      expect(conversationUpdateOneMock).toHaveBeenCalledTimes(1);
      expect(conversationUpdateOneMock).toHaveBeenCalledWith(
        {
          directKey: [USER_A, USER_B].sort().join("_"),
          status: "pending",
          initiatedBy: new mongoose.Types.ObjectId(USER_B),
        },
        expect.objectContaining({
          $set: expect.objectContaining({
            status: "active",
            acceptedAt: expect.any(Date),
          }),
        }),
      );

      expect(await respondToFollowRequest(USER_A, USER_B, "approve")).toEqual({
        ok: false,
      });
      expect(conversationUpdateOneMock).toHaveBeenCalledTimes(1);
    });

    it("declines a pending request and reports whether it was deleted", async () => {
      followDeleteOneMock
        .mockResolvedValueOnce({ deletedCount: 1 })
        .mockResolvedValueOnce({ deletedCount: 0 });

      expect(await respondToFollowRequest(USER_A, USER_B, "decline")).toEqual({
        ok: true,
      });
      expect(await respondToFollowRequest(USER_A, USER_B, "decline")).toEqual({
        ok: false,
      });
      expect(conversationUpdateOneMock).not.toHaveBeenCalled();
    });
  });

  describe("approveAllPendingRequests", () => {
    it("returns modifiedCount or 0 when undefined", async () => {
      followUpdateManyMock
        .mockResolvedValueOnce({ modifiedCount: 3 })
        .mockResolvedValueOnce({});

      expect(await approveAllPendingRequests(USER_A)).toBe(3);
      expect(await approveAllPendingRequests(USER_A)).toBe(0);
    });
  });

  describe("list queries", () => {
    const mockFindChain = (rows: unknown[]) => {
      followFindMock.mockReturnValueOnce({
        sort: vi.fn().mockReturnValueOnce({
          populate: vi.fn().mockReturnValueOnce({
            lean: vi.fn().mockResolvedValueOnce(rows),
          }),
        }),
      });
    };

    it("getFollowersList maps populated followers and filters null entries", async () => {
      mockFindChain([
        {
          follower: {
            _id: new mongoose.Types.ObjectId(USER_A),
            username: "alice",
            name: "Alice",
            image: "https://img/a.png",
            isPrivate: true,
          },
        },
        { follower: null },
      ]);

      expect(await getFollowersList(USER_B)).toEqual([
        {
          _id: USER_A,
          username: "alice",
          name: "Alice",
          image: "https://img/a.png",
          isPrivate: true,
        },
      ]);
    });

    it("getFollowingList maps populated following users with defaults", async () => {
      mockFindChain([
        {
          following: {
            _id: new mongoose.Types.ObjectId(USER_B),
            username: "bob",
            name: "Bob",
          },
        },
        { following: null },
      ]);

      expect(await getFollowingList(USER_A)).toEqual([
        {
          _id: USER_B,
          username: "bob",
          name: "Bob",
          image: "",
          isPrivate: false,
        },
      ]);
    });

    it("getPendingFollowRequests maps pending requesters", async () => {
      mockFindChain([
        {
          follower: {
            _id: new mongoose.Types.ObjectId(USER_A),
            username: "alice",
            name: "Alice",
          },
        },
      ]);

      expect(await getPendingFollowRequests(USER_B)).toEqual([
        {
          _id: USER_A,
          username: "alice",
          name: "Alice",
          image: "",
          isPrivate: false,
        },
      ]);
    });
  });

  describe("updateUserPrivacy", () => {
    it("updates privacy without approving requests when set to private", async () => {
      userFindByIdAndUpdateMock.mockResolvedValueOnce({});

      const result = await updateUserPrivacy(USER_A, true);

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(USER_A, {
        $set: { isPrivate: true },
      });
      expect(followUpdateManyMock).not.toHaveBeenCalled();
      expect(result).toEqual({ isPrivate: true, approvedCount: 0 });
    });

    it("approves all pending requests when switching to public", async () => {
      userFindByIdAndUpdateMock.mockResolvedValueOnce({});
      followUpdateManyMock.mockResolvedValueOnce({ modifiedCount: 4 });

      const result = await updateUserPrivacy(USER_A, false);

      expect(result).toEqual({ isPrivate: false, approvedCount: 4 });
    });
  });
});
