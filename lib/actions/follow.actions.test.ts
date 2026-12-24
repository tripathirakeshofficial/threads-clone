import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  getUserByClerkIdMock,
  toggleFollowMock,
  respondToFollowRequestMock,
  updateUserPrivacyMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  toggleFollowMock: vi.fn(),
  respondToFollowRequestMock: vi.fn(),
  updateUserPrivacyMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/follow.actions", () => ({
  toggleFollow: toggleFollowMock,
  respondToFollowRequest: respondToFollowRequestMock,
  updateUserPrivacy: updateUserPrivacyMock,
}));

import {
  respondToFollowRequestAction,
  toggleFollowAction,
  updateAccountPrivacyAction,
} from "@/lib/actions/follow.actions";

const USER_A = "507f1f77bcf86cd799439011";
const USER_B = "507f1f77bcf86cd799439012";

describe("lib/actions/follow.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValue({ _id: USER_A });
  });

  describe("toggleFollowAction", () => {
    it("rejects unauthenticated users and missing profiles", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await toggleFollowAction(USER_B)).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });

      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(await toggleFollowAction(USER_B)).toEqual({
        success: false,
        message: "User profile not found. Please complete onboarding.",
      });
    });

    it("rejects invalid user IDs and self-follow attempts", async () => {
      expect(await toggleFollowAction("bad-id")).toEqual({
        success: false,
        message: "Invalid user ID.",
      });

      expect(await toggleFollowAction(USER_A)).toEqual({
        success: false,
        message: "You cannot follow yourself.",
      });
    });

    it.each([
      { status: "active" as const, message: "Followed successfully." },
      { status: "pending" as const, message: "Follow request sent." },
      { status: "none" as const, message: "Unfollowed successfully." },
    ])(
      "returns $status status and revalidates paths",
      async ({ status, message }) => {
        toggleFollowMock.mockResolvedValueOnce({ status });

        const result = await toggleFollowAction(USER_B);

        expect(result).toEqual({ success: true, status, message });
        expect(revalidatePathMock).toHaveBeenCalledWith("/");
        expect(revalidatePathMock).toHaveBeenCalledWith("/[username]", "page");
      },
    );

    it("handles unexpected errors gracefully", async () => {
      toggleFollowMock.mockRejectedValueOnce(new Error("DB error"));

      expect(await toggleFollowAction(USER_B)).toEqual({
        success: false,
        message: "Unable to update follow status. Please try again.",
      });
    });
  });

  describe("respondToFollowRequestAction", () => {
    it("validates auth, requester ID, and action", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await respondToFollowRequestAction(USER_B, "approve")).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });

      expect(await respondToFollowRequestAction("bad", "approve")).toEqual({
        success: false,
        message: "Invalid requester ID.",
      });

      expect(await respondToFollowRequestAction(USER_B, "block")).toEqual({
        success: false,
        message: "Invalid follow request action.",
      });
    });

    it("returns error when request is not found", async () => {
      respondToFollowRequestMock.mockResolvedValueOnce({ ok: false });

      expect(await respondToFollowRequestAction(USER_B, "approve")).toEqual({
        success: false,
        message: "Follow request not found or already handled.",
      });
    });

    it("approves and declines requests and revalidates paths", async () => {
      respondToFollowRequestMock
        .mockResolvedValueOnce({ ok: true })
        .mockResolvedValueOnce({ ok: true });

      expect(await respondToFollowRequestAction(USER_B, "approve")).toEqual({
        success: true,
        message: "Follow request approved.",
      });
      expect(await respondToFollowRequestAction(USER_B, "decline")).toEqual({
        success: true,
        message: "Follow request declined.",
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/settings");
    });

    it("handles unexpected errors gracefully", async () => {
      respondToFollowRequestMock.mockRejectedValueOnce(new Error("DB error"));

      expect(await respondToFollowRequestAction(USER_B, "approve")).toEqual({
        success: false,
        message: "Unable to respond to follow request. Please try again.",
      });
    });
  });

  describe("updateAccountPrivacyAction", () => {
    it("validates auth and boolean input", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await updateAccountPrivacyAction(true)).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });

      expect(await updateAccountPrivacyAction("yes")).toEqual({
        success: false,
        message: "Invalid privacy setting.",
      });
    });

    it("handles private, public without pending, and public with approved requests", async () => {
      updateUserPrivacyMock
        .mockResolvedValueOnce({ isPrivate: true, approvedCount: 0 })
        .mockResolvedValueOnce({ isPrivate: false, approvedCount: 0 })
        .mockResolvedValueOnce({ isPrivate: false, approvedCount: 2 });

      expect(await updateAccountPrivacyAction(true)).toEqual({
        success: true,
        isPrivate: true,
        approvedCount: 0,
        message: "Your account is now private.",
      });

      expect(await updateAccountPrivacyAction(false)).toEqual({
        success: true,
        isPrivate: false,
        approvedCount: 0,
        message: "Your account is now public.",
      });

      expect(await updateAccountPrivacyAction(false)).toEqual({
        success: true,
        isPrivate: false,
        approvedCount: 2,
        message:
          "Your account is now public and 2 pending request(s) were approved.",
      });
    });

    it("handles unexpected errors gracefully", async () => {
      updateUserPrivacyMock.mockRejectedValueOnce(new Error("DB error"));

      expect(await updateAccountPrivacyAction(true)).toEqual({
        success: false,
        message: "Unable to update privacy settings. Please try again.",
      });
    });
  });
});
