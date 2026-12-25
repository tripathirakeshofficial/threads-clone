import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  getUserByClerkIdMock,
  updateUserInteractionControlsMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  updateUserInteractionControlsMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/database/models/user.model", () => ({
  ALLOW_MENTIONS_OPTIONS: ["everyone", "following", "none"],
  REPLY_AUDIENCE_OPTIONS: ["everyone", "following", "mentioned"],
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/settings.actions", () => ({
  updateUserInteractionControls: updateUserInteractionControlsMock,
}));

import { updateInteractionControlsAction } from "@/lib/actions/settings.actions";

describe("lib/actions/settings.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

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
      hideLikeCounts: true,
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
      hideLikeCounts: true,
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
      hideLikeCounts: true,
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
      hideLikeCounts: true,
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
      hideLikeCounts: true,
    });

    expect(updateUserInteractionControlsMock).toHaveBeenCalledWith("user_1", {
      allowMentions: "following",
      defaultReplyAudience: "mentioned",
      hideLikeCounts: true,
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
      hideLikeCounts: false,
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
