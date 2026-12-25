import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  connectToDatabaseMock,
  userFindOneMock,
  communityFindOneMock,
  getActivityFeedMock,
  getUnreadActivityCountMock,
  markActivityAsReadMock,
  markActivityItemAsReadMock,
  getActiveCommunityMembershipMock,
  approveCommunityRequestMock,
  rejectCommunityRequestMock,
  respondToFollowRequestMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  connectToDatabaseMock: vi.fn(),
  userFindOneMock: vi.fn(),
  communityFindOneMock: vi.fn(),
  getActivityFeedMock: vi.fn(),
  getUnreadActivityCountMock: vi.fn(),
  markActivityAsReadMock: vi.fn(),
  markActivityItemAsReadMock: vi.fn(),
  getActiveCommunityMembershipMock: vi.fn(),
  approveCommunityRequestMock: vi.fn(),
  rejectCommunityRequestMock: vi.fn(),
  respondToFollowRequestMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findOne: userFindOneMock,
  },
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    findOne: communityFindOneMock,
  },
}));

vi.mock("@/database/actions/activity.actions", () => ({
  getActivityFeed: getActivityFeedMock,
  getUnreadActivityCount: getUnreadActivityCountMock,
  markActivityAsRead: markActivityAsReadMock,
  markActivityItemAsRead: markActivityItemAsReadMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getActiveCommunityMembership: getActiveCommunityMembershipMock,
}));

vi.mock("@/database/actions/community-request.actions", () => ({
  approveCommunityRequest: approveCommunityRequestMock,
  rejectCommunityRequest: rejectCommunityRequestMock,
}));

vi.mock("@/database/actions/follow.actions", () => ({
  respondToFollowRequest: respondToFollowRequestMock,
}));

import {
  fetchActivityFeedAction,
  fetchUnreadActivityCountAction,
  markActivityAsReadAction,
  markActivityItemAsReadAction,
  respondToActivityCommunityRequestAction,
  respondToActivityFollowRequestAction,
} from "@/lib/actions/activity.actions";

const makeLeanChain = <T>(result: T) => ({
  select: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(result),
});

describe("lib/actions/activity.actions", () => {
  const currentUserId = new Types.ObjectId();
  const requesterId = new Types.ObjectId();
  const communityId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();

  const currentUser = { _id: currentUserId, username: "alice" };

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    authMock.mockResolvedValue({ userId: "clerk_1" });
    userFindOneMock.mockReturnValue(makeLeanChain(currentUser));
  });

  describe("fetchActivityFeedAction", () => {
    it("returns Unauthorized when signed out", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      const result = await fetchActivityFeedAction();

      expect(result).toEqual({ ok: false, error: "Unauthorized" });
      expect(getActivityFeedMock).not.toHaveBeenCalled();
    });

    it("fetches feed with valid filter, cursor, and limit", async () => {
      const feed = { items: [], nextCursor: null, hasMore: false };
      getActivityFeedMock.mockResolvedValueOnce(feed);

      const result = await fetchActivityFeedAction({
        filter: "likes",
        cursor: "cursor_1",
        limit: 10,
      });

      expect(getActivityFeedMock).toHaveBeenCalledWith(currentUserId, {
        filter: "likes",
        cursor: "cursor_1",
        limit: 10,
      });
      expect(result).toEqual({ ok: true, data: feed });
    });

    it("defaults invalid filter and omitted options", async () => {
      const feed = { items: [], nextCursor: null, hasMore: false };
      getActivityFeedMock.mockResolvedValueOnce(feed);

      const result = await fetchActivityFeedAction({
        filter: "bogus" as never,
      });

      expect(getActivityFeedMock).toHaveBeenCalledWith(currentUserId, {
        filter: "all",
        cursor: null,
        limit: 20,
      });
      expect(result).toEqual({ ok: true, data: feed });
    });
  });

  describe("fetchUnreadActivityCountAction", () => {
    it("returns Unauthorized when no DB user exists", async () => {
      userFindOneMock.mockReturnValueOnce(makeLeanChain(null));

      expect(await fetchUnreadActivityCountAction()).toEqual({
        ok: false,
        error: "Unauthorized",
      });
    });

    it("returns unread activity count", async () => {
      getUnreadActivityCountMock.mockResolvedValueOnce(7);

      expect(await fetchUnreadActivityCountAction()).toEqual({
        ok: true,
        count: 7,
      });
      expect(getUnreadActivityCountMock).toHaveBeenCalledWith(currentUserId);
    });
  });

  describe("markActivityAsReadAction", () => {
    it("returns Unauthorized when signed out", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      expect(await markActivityAsReadAction()).toEqual({
        ok: false,
        error: "Unauthorized",
      });
    });

    it("marks activity as read, revalidates paths, and returns ISO timestamp", async () => {
      const updatedAt = new Date("2026-12-25T07:00:00.000Z");
      markActivityAsReadMock.mockResolvedValueOnce(updatedAt);

      const result = await markActivityAsReadAction();

      expect(markActivityAsReadMock).toHaveBeenCalledWith(currentUserId);
      expect(revalidatePathMock).toHaveBeenCalledWith("/activity");
      expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
      expect(result).toEqual({
        ok: true,
        lastCheckedActivityAt: updatedAt.toISOString(),
      });
    });
  });

  describe("markActivityItemAsReadAction", () => {
    it("returns Unauthorized when signed out", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      expect(await markActivityItemAsReadAction("reply:1")).toEqual({
        ok: false,
        error: "Unauthorized",
      });
    });

    it("rejects blank activity IDs", async () => {
      expect(await markActivityItemAsReadAction("   ")).toEqual({
        ok: false,
        error: "Invalid activity ID",
      });
      expect(markActivityItemAsReadMock).not.toHaveBeenCalled();
    });

    it("marks item as read, revalidates paths, and returns unreadCount", async () => {
      markActivityItemAsReadMock.mockResolvedValueOnce(2);

      const result = await markActivityItemAsReadAction("reply:1");

      expect(markActivityItemAsReadMock).toHaveBeenCalledWith(
        currentUserId,
        "reply:1",
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/activity");
      expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
      expect(result).toEqual({ ok: true, unreadCount: 2 });
    });
  });

  describe("respondToActivityFollowRequestAction", () => {
    it("returns Unauthorized when signed out", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      expect(
        await respondToActivityFollowRequestAction(
          String(requesterId),
          "approve",
        ),
      ).toEqual({ ok: false, error: "Unauthorized" });
    });

    it("rejects invalid requester ObjectId", async () => {
      expect(
        await respondToActivityFollowRequestAction("not-an-id", "approve"),
      ).toEqual({ ok: false, error: "Invalid requester ID" });
    });

    it("delegates to respondToFollowRequest and revalidates paths", async () => {
      respondToFollowRequestMock.mockResolvedValueOnce({ ok: true });

      const result = await respondToActivityFollowRequestAction(
        String(requesterId),
        "decline",
      );

      expect(respondToFollowRequestMock).toHaveBeenCalledWith(
        String(currentUserId),
        String(requesterId),
        "decline",
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/activity");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@alice");
      expect(result).toEqual({ ok: true });
    });
  });

  describe("respondToActivityCommunityRequestAction", () => {
    it("returns Unauthorized when signed out", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      expect(
        await respondToActivityCommunityRequestAction(
          String(communityId),
          String(requesterId),
          "approve",
        ),
      ).toEqual({ ok: false, error: "Unauthorized" });
    });

    it("rejects invalid community or requester ObjectIds", async () => {
      expect(
        await respondToActivityCommunityRequestAction(
          "bad-id",
          String(requesterId),
          "approve",
        ),
      ).toEqual({ ok: false, error: "Invalid community or user ID" });
    });

    it("returns error when active community is not found", async () => {
      communityFindOneMock.mockReturnValueOnce(makeLeanChain(null));

      expect(
        await respondToActivityCommunityRequestAction(
          String(communityId),
          String(requesterId),
          "approve",
        ),
      ).toEqual({ ok: false, error: "Community not found" });
    });

    it("returns Forbidden when user is neither owner nor admin/moderator", async () => {
      communityFindOneMock.mockReturnValueOnce(
        makeLeanChain({ _id: communityId, publicId: "pub_1", ownerId }),
      );
      getActiveCommunityMembershipMock.mockResolvedValueOnce({
        role: "member",
      });

      expect(
        await respondToActivityCommunityRequestAction(
          String(communityId),
          String(requesterId),
          "approve",
        ),
      ).toEqual({ ok: false, error: "Forbidden" });
    });

    it("allows community owner to approve a pending request", async () => {
      communityFindOneMock.mockReturnValueOnce(
        makeLeanChain({
          _id: communityId,
          publicId: "pub_1",
          ownerId: currentUserId,
        }),
      );
      approveCommunityRequestMock.mockResolvedValueOnce({ status: "approved" });

      const result = await respondToActivityCommunityRequestAction(
        String(communityId),
        String(requesterId),
        "approve",
      );

      expect(getActiveCommunityMembershipMock).not.toHaveBeenCalled();
      expect(approveCommunityRequestMock).toHaveBeenCalledWith(
        communityId,
        requesterId,
        currentUserId,
        "member",
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/activity");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/pub_1");
      expect(result).toEqual({ ok: true, status: "approved" });
    });

    it("allows admin/moderator to decline a request", async () => {
      communityFindOneMock.mockReturnValueOnce(
        makeLeanChain({ _id: communityId, publicId: "pub_1", ownerId }),
      );
      getActiveCommunityMembershipMock.mockResolvedValueOnce({ role: "admin" });
      rejectCommunityRequestMock.mockResolvedValueOnce({ status: "rejected" });

      const result = await respondToActivityCommunityRequestAction(
        String(communityId),
        String(requesterId),
        "decline",
      );

      expect(rejectCommunityRequestMock).toHaveBeenCalledWith(
        communityId,
        requesterId,
      );
      expect(result).toEqual({ ok: true, status: "rejected" });
    });

    it("returns error when request is no longer pending", async () => {
      communityFindOneMock.mockReturnValueOnce(
        makeLeanChain({
          _id: communityId,
          publicId: "pub_1",
          ownerId: currentUserId,
        }),
      );
      approveCommunityRequestMock.mockResolvedValueOnce({
        status: "not_found",
      });

      const result = await respondToActivityCommunityRequestAction(
        String(communityId),
        String(requesterId),
        "approve",
      );

      expect(result).toEqual({
        ok: false,
        status: "not_found",
        error: "Request no longer pending",
      });
    });
  });
});
