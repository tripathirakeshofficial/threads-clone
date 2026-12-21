import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  getUserByClerkIdMock,
  getThreadByIdMock,
  createLikeMock,
  deleteLikeMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getThreadByIdMock: vi.fn(),
  createLikeMock: vi.fn(),
  deleteLikeMock: vi.fn(),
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

vi.mock("@/database/actions/thread.actions", () => ({
  getThreadById: getThreadByIdMock,
}));

vi.mock("@/database/actions/like.actions", () => ({
  createLike: createLikeMock,
  deleteLike: deleteLikeMock,
}));

import { likeThread, unlikeThread } from "@/lib/actions/like.actions";

describe("lib/actions/like.actions", () => {
  const userId = new Types.ObjectId();
  const threadId = new Types.ObjectId();
  const threadIdString = threadId.toString();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("likeThread", () => {
    it("rejects unauthenticated users", async () => {
      authMock.mockResolvedValue({ userId: null });

      const result = await likeThread(threadIdString);

      expect(result).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects non-string or invalid ObjectId threadIds", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      expect(await likeThread(123)).toEqual({
        success: false,
        message: "Invalid thread ID.",
      });
      expect(await likeThread("not-a-valid-id")).toEqual({
        success: false,
        message: "Invalid thread ID.",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects when user profile or thread is not found", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);

      expect(await likeThread(threadIdString)).toEqual({
        success: false,
        message: "User profile not found. Please complete onboarding.",
      });
      expect(getThreadByIdMock).toHaveBeenCalledWith(threadIdString);

      getUserByClerkIdMock.mockResolvedValueOnce({ _id: userId });
      getThreadByIdMock.mockResolvedValueOnce(null);

      expect(await likeThread(threadIdString)).toEqual({
        success: false,
        message: "Thread not found.",
      });
      expect(createLikeMock).not.toHaveBeenCalled();
    });

    it("creates a like and revalidates home and thread pages", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getThreadByIdMock.mockResolvedValue({ _id: threadId });
      createLikeMock.mockResolvedValue(undefined);

      const result = await likeThread(threadIdString);

      expect(createLikeMock).toHaveBeenCalledWith(userId, threadId);
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith(
        "/thread/[threadId]",
        "page",
      );
      expect(result).toEqual({
        success: true,
        message: "Thread liked successfully.",
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getThreadByIdMock.mockResolvedValue({ _id: threadId });
      createLikeMock.mockRejectedValue(new Error("DB error"));

      expect(await likeThread(threadIdString)).toEqual({
        success: false,
        message: "Unable to like this thread. Please try again.",
      });
    });
  });

  describe("unlikeThread", () => {
    it("returns context validation errors without deleting", async () => {
      authMock.mockResolvedValue({ userId: null });

      expect(await unlikeThread(threadIdString)).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });
      expect(deleteLikeMock).not.toHaveBeenCalled();
    });

    it("deletes a like and revalidates home and thread pages", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getThreadByIdMock.mockResolvedValue({ _id: threadId });
      deleteLikeMock.mockResolvedValue(undefined);

      const result = await unlikeThread(threadIdString);

      expect(deleteLikeMock).toHaveBeenCalledWith(userId, threadId);
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith(
        "/thread/[threadId]",
        "page",
      );
      expect(result).toEqual({
        success: true,
        message: "Like removed successfully.",
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getThreadByIdMock.mockResolvedValue({ _id: threadId });
      deleteLikeMock.mockRejectedValue(new Error("DB error"));

      expect(await unlikeThread(threadIdString)).toEqual({
        success: false,
        message: "Unable to remove this like. Please try again.",
      });
    });
  });
});
