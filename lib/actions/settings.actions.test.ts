import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  clerkDeleteUserMock,
  clerkClientMock,
  revalidatePathMock,
  connectToDatabaseMock,
  getUserByClerkIdMock,
  updateUserInteractionControlsMock,
  updateUserNotificationPreferencesMock,
  updateUserContentPreferencesMock,
  userUpdateOneMock,
  userDeleteOneMock,
  followDeleteManyMock,
  likeDeleteManyMock,
  bookmarkDeleteManyMock,
  repostDeleteManyMock,
  communityMemberDeleteManyMock,
  threadDeleteManyMock,
} = vi.hoisted(() => {
  const clerkDeleteUserMock = vi.fn();
  return {
    authMock: vi.fn(),
    clerkDeleteUserMock,
    clerkClientMock: vi.fn().mockResolvedValue({
      users: { deleteUser: clerkDeleteUserMock },
    }),
    revalidatePathMock: vi.fn(),
    connectToDatabaseMock: vi.fn(),
    getUserByClerkIdMock: vi.fn(),
    updateUserInteractionControlsMock: vi.fn(),
    updateUserNotificationPreferencesMock: vi.fn(),
    updateUserContentPreferencesMock: vi.fn(),
    userUpdateOneMock: vi.fn(),
    userDeleteOneMock: vi.fn(),
    followDeleteManyMock: vi.fn(),
    likeDeleteManyMock: vi.fn(),
    bookmarkDeleteManyMock: vi.fn(),
    repostDeleteManyMock: vi.fn(),
    communityMemberDeleteManyMock: vi.fn(),
    threadDeleteManyMock: vi.fn(),
  };
});

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
  clerkClient: clerkClientMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/settings.actions", () => ({
  updateUserInteractionControls: updateUserInteractionControlsMock,
  updateUserNotificationPreferences: updateUserNotificationPreferencesMock,
  updateUserContentPreferences: updateUserContentPreferencesMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    updateOne: userUpdateOneMock,
    deleteOne: userDeleteOneMock,
  },
}));

vi.mock("@/database/models/follow.model", () => ({
  default: { deleteMany: followDeleteManyMock },
}));

vi.mock("@/database/models/like.model", () => ({
  default: { deleteMany: likeDeleteManyMock },
}));

vi.mock("@/database/models/bookmark.model", () => ({
  default: { deleteMany: bookmarkDeleteManyMock },
}));

vi.mock("@/database/models/repost.model", () => ({
  default: { deleteMany: repostDeleteManyMock },
}));

vi.mock("@/database/models/community-member.model", () => ({
  default: { deleteMany: communityMemberDeleteManyMock },
}));

vi.mock("@/database/models/thread.model", () => ({
  default: { deleteMany: threadDeleteManyMock },
}));

import {
  deactivateAccountAction,
  deleteAccountAction,
  updateContentPreferencesAction,
  updateInteractionControlsAction,
  updateNotificationPreferencesAction,
} from "@/lib/actions/settings.actions";

describe("lib/actions/settings.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clerkClientMock.mockResolvedValue({
      users: { deleteUser: clerkDeleteUserMock },
    });
  });

  describe("updateInteractionControlsAction", () => {
    it("rejects empty or invalid payloads before checking auth", async () => {
      const emptyResult = await updateInteractionControlsAction({});
      expect(emptyResult).toEqual({
        success: false,
        message: "At least one interaction setting must be provided.",
      });

      const invalidResult = await updateInteractionControlsAction({
        // @ts-expect-error testing runtime Zod validation
        allowMentions: "invalid_option",
      });
      expect(invalidResult.success).toBe(false);
      expect(authMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated users", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      const result = await updateInteractionControlsAction({
        hideCounts: true,
      });

      expect(result).toEqual({
        success: false,
        message: "You must be signed in to update settings.",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects users who have not completed onboarding", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);

      const result = await updateInteractionControlsAction({
        hideCounts: true,
      });

      expect(result).toEqual({
        success: false,
        message: "Complete onboarding before updating settings.",
      });
      expect(updateUserInteractionControlsMock).not.toHaveBeenCalled();
    });

    it("returns failure when the database update returns null", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserInteractionControlsMock.mockResolvedValueOnce(null);

      const result = await updateInteractionControlsAction({
        hideCounts: true,
      });

      expect(result).toEqual({
        success: false,
        message: "Unable to find your account.",
      });
      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("updates controls, revalidates paths, and returns the updated state", async () => {
      const updatedState = {
        allowMentions: "following" as const,
        defaultReplyAudience: "mentioned" as const,
        hideCounts: true,
      };

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserInteractionControlsMock.mockResolvedValueOnce(updatedState);

      const result = await updateInteractionControlsAction({
        allowMentions: "following",
        defaultReplyAudience: "mentioned",
        hideCounts: true,
      });

      expect(updateUserInteractionControlsMock).toHaveBeenCalledWith("user_1", {
        allowMentions: "following",
        defaultReplyAudience: "mentioned",
        hideCounts: true,
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/settings");
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@rakesh");
      expect(result).toEqual({
        success: true,
        data: updatedState,
        message: "Interaction settings updated.",
      });
    });

    it("logs and returns a generic error message when the update throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserInteractionControlsMock.mockRejectedValueOnce(
        new Error("DB error"),
      );

      const result = await updateInteractionControlsAction({
        hideCounts: false,
      });

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Failed to update interaction controls:",
        expect.any(Error),
      );
      expect(result).toEqual({
        success: false,
        message: "Unable to update interaction settings right now.",
      });

      consoleErrorSpy.mockRestore();
    });
  });

  describe("updateNotificationPreferencesAction", () => {
    it("rejects empty payloads before checking auth", async () => {
      const result = await updateNotificationPreferencesAction({});
      expect(result).toEqual({
        success: false,
        message: "At least one notification setting must be provided.",
      });
      expect(authMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated and non-onboarded users", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(
        await updateNotificationPreferencesAction({ pauseAll: true }),
      ).toEqual({
        success: false,
        message: "You must be signed in to update settings.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(
        await updateNotificationPreferencesAction({ pauseAll: true }),
      ).toEqual({
        success: false,
        message: "Complete onboarding before updating settings.",
      });
    });

    it("updates preferences and revalidates /settings and /activity", async () => {
      const updated = {
        pauseAll: true,
        follows: true,
        followRequests: true,
        likes: true,
        replies: true,
        mentions: true,
        communities: true,
        messages: true,
      };

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserNotificationPreferencesMock.mockResolvedValueOnce(updated);

      const result = await updateNotificationPreferencesAction({
        pauseAll: true,
      });

      expect(updateUserNotificationPreferencesMock).toHaveBeenCalledWith(
        "user_1",
        { pauseAll: true },
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/settings");
      expect(revalidatePathMock).toHaveBeenCalledWith("/activity");
      expect(result).toEqual({
        success: true,
        data: updated,
        message: "Notification preferences updated.",
      });
    });

    it("handles missing account and thrown errors", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserNotificationPreferencesMock.mockResolvedValueOnce(null);

      expect(
        await updateNotificationPreferencesAction({ likes: false }),
      ).toEqual({
        success: false,
        message: "Unable to find your account.",
      });

      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserNotificationPreferencesMock.mockRejectedValueOnce(
        new Error("DB error"),
      );

      expect(
        await updateNotificationPreferencesAction({ likes: false }),
      ).toEqual({
        success: false,
        message: "Unable to update notification preferences right now.",
      });
      consoleErrorSpy.mockRestore();
    });
  });

  describe("updateContentPreferencesAction", () => {
    it("rejects empty payloads before checking auth", async () => {
      const result = await updateContentPreferencesAction({});
      expect(result).toEqual({
        success: false,
        message: "At least one content setting must be provided.",
      });
      expect(authMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated and non-onboarded users", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(
        await updateContentPreferencesAction({ defaultFeed: "following" }),
      ).toEqual({
        success: false,
        message: "You must be signed in to update settings.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(
        await updateContentPreferencesAction({ defaultFeed: "following" }),
      ).toEqual({
        success: false,
        message: "Complete onboarding before updating settings.",
      });
    });

    it("updates preferences and revalidates /settings and /", async () => {
      const updated = {
        defaultFeed: "following" as const,
        hideSensitiveMedia: true,
        hiddenWords: ["spoiler"],
      };

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserContentPreferencesMock.mockResolvedValueOnce(updated);

      const result = await updateContentPreferencesAction({
        defaultFeed: "following",
        hiddenWords: ["  Spoiler ", "spoiler"],
      });

      expect(updateUserContentPreferencesMock).toHaveBeenCalledWith("user_1", {
        defaultFeed: "following",
        hiddenWords: ["spoiler"],
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/settings");
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(result).toEqual({
        success: true,
        data: updated,
        message: "Content preferences updated.",
      });
    });

    it("handles missing account and thrown errors", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserContentPreferencesMock.mockResolvedValueOnce(null);

      expect(
        await updateContentPreferencesAction({ hideSensitiveMedia: true }),
      ).toEqual({
        success: false,
        message: "Unable to find your account.",
      });

      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      updateUserContentPreferencesMock.mockRejectedValueOnce(
        new Error("DB error"),
      );

      expect(
        await updateContentPreferencesAction({ hideSensitiveMedia: true }),
      ).toEqual({
        success: false,
        message: "Unable to update content preferences right now.",
      });
      consoleErrorSpy.mockRestore();
    });
  });

  describe("deactivateAccountAction", () => {
    it("rejects unauthenticated and missing users", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await deactivateAccountAction()).toEqual({
        success: false,
        message: "You must be signed in to deactivate your account.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(await deactivateAccountAction()).toEqual({
        success: false,
        message: "Unable to find your account.",
      });
    });

    it("marks the user as deactivated and revalidates paths", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      userUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });

      const result = await deactivateAccountAction();

      expect(connectToDatabaseMock).toHaveBeenCalled();
      expect(userUpdateOneMock).toHaveBeenCalledWith(
        { _id: "user_1" },
        { $set: { isDeactivated: true } },
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/settings");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@rakesh");
      expect(result).toEqual({
        success: true,
        message: "Your account has been deactivated. Signing you out...",
      });
    });

    it("returns a generic error when deactivation throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      userUpdateOneMock.mockRejectedValueOnce(new Error("DB error"));

      expect(await deactivateAccountAction()).toEqual({
        success: false,
        message: "Unable to deactivate your account right now.",
      });
      consoleErrorSpy.mockRestore();
    });
  });

  describe("deleteAccountAction", () => {
    it("rejects unauthenticated and missing users", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await deleteAccountAction()).toEqual({
        success: false,
        message: "You must be signed in to delete your account.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(await deleteAccountAction()).toEqual({
        success: false,
        message: "Unable to find your account.",
      });
    });

    it("deletes user records, deletes the Clerk user, and revalidates paths", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });

      const result = await deleteAccountAction();

      expect(connectToDatabaseMock).toHaveBeenCalled();
      expect(followDeleteManyMock).toHaveBeenCalledWith({
        $or: [{ follower: "user_1" }, { following: "user_1" }],
      });
      expect(likeDeleteManyMock).toHaveBeenCalledWith({ user: "user_1" });
      expect(bookmarkDeleteManyMock).toHaveBeenCalledWith({ userId: "user_1" });
      expect(repostDeleteManyMock).toHaveBeenCalledWith({ userId: "user_1" });
      expect(communityMemberDeleteManyMock).toHaveBeenCalledWith({
        userId: "user_1",
      });
      expect(threadDeleteManyMock).toHaveBeenCalledWith({ author: "user_1" });
      expect(userDeleteOneMock).toHaveBeenCalledWith({ _id: "user_1" });
      expect(clerkDeleteUserMock).toHaveBeenCalledWith("clerk_123");
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/settings");
      expect(result).toEqual({
        success: true,
        message: "Your account has been permanently deleted.",
      });
    });

    it("returns a generic error when deletion throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: "user_1",
        username: "rakesh",
      });
      clerkDeleteUserMock.mockRejectedValueOnce(new Error("Clerk error"));

      expect(await deleteAccountAction()).toEqual({
        success: false,
        message: "Unable to delete your account right now.",
      });
      consoleErrorSpy.mockRestore();
    });
  });
});
