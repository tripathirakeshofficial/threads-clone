import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  connectToDatabaseMock,
  createRepostMock,
  deleteRepostMock,
  getThreadByIdMock,
  getUserByClerkIdMock,
  communityFindByIdMock,
  communitySelectMock,
  communityLeanMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  connectToDatabaseMock: vi.fn(),
  createRepostMock: vi.fn(),
  deleteRepostMock: vi.fn(),
  getThreadByIdMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  communityFindByIdMock: vi.fn(),
  communitySelectMock: vi.fn(),
  communityLeanMock: vi.fn(),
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

vi.mock("@/database/actions/repost.actions", () => ({
  createRepost: createRepostMock,
  deleteRepost: deleteRepostMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getThreadById: getThreadByIdMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    findById: communityFindByIdMock,
  },
}));

import { repostThread, unrepostThread } from "@/lib/actions/repost.actions";

describe("lib/actions/repost.actions", () => {
  const userId = new Types.ObjectId();
  const threadId = new Types.ObjectId();
  const communityId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    communityFindByIdMock.mockReturnValue({ select: communitySelectMock });
    communitySelectMock.mockReturnValue({ lean: communityLeanMock });
  });

  describe("repostThread", () => {
    it("rejects unauthenticated users and invalid thread IDs", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await repostThread(threadId.toString())).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_1" });
      expect(await repostThread("not-an-id")).toEqual({
        success: false,
        message: "Invalid thread ID.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_1" });
      expect(await repostThread(123)).toEqual({
        success: false,
        message: "Invalid thread ID.",
      });
    });

    it("rejects when user profile or thread is missing", async () => {
      authMock.mockResolvedValue({ userId: "clerk_1" });

      getUserByClerkIdMock.mockResolvedValueOnce(null);
      getThreadByIdMock.mockResolvedValueOnce({ _id: threadId });
      expect(await repostThread(threadId.toString())).toEqual({
        success: false,
        message: "User profile not found. Please complete onboarding.",
      });

      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: userId,
        username: "rakesh",
      });
      getThreadByIdMock.mockResolvedValueOnce(null);
      expect(await repostThread(threadId.toString())).toEqual({
        success: false,
        message: "Thread not found.",
      });
    });

    it("rejects replies, private-account threads, and private/inactive community threads", async () => {
      authMock.mockResolvedValue({ userId: "clerk_1" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "rakesh",
      });

      // Reply
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        parentId: new Types.ObjectId(),
        author: { username: "alice", isPrivate: false },
      });
      expect(await repostThread(threadId.toString())).toEqual({
        success: false,
        message: "Replies cannot be reposted yet.",
      });

      // Private account
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        parentId: null,
        author: { username: "alice", isPrivate: true },
      });
      expect(await repostThread(threadId.toString())).toEqual({
        success: false,
        message: "Threads from private accounts cannot be reposted.",
      });

      // Private community
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        parentId: null,
        communityId,
        author: { username: "alice", isPrivate: false },
      });
      communityLeanMock.mockResolvedValueOnce({
        visibility: "private",
        status: "active",
      });
      expect(await repostThread(threadId.toString())).toEqual({
        success: false,
        message: "Threads from private communities cannot be reposted.",
      });

      // Inactive or missing community
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        parentId: null,
        communityId,
        author: { username: "alice", isPrivate: false },
      });
      communityLeanMock.mockResolvedValueOnce(null);
      expect(await repostThread(threadId.toString())).toEqual({
        success: false,
        message: "Threads from private communities cannot be reposted.",
      });

      expect(createRepostMock).not.toHaveBeenCalled();
    });

    it("reposts a public community thread and revalidates home, profile, and thread paths", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_1" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: userId,
        username: "rakesh",
      });
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        publicId: "pub_1",
        parentId: null,
        communityId,
        author: { username: "alice", isPrivate: false },
      });
      communityLeanMock.mockResolvedValueOnce({
        visibility: "public",
        status: "active",
      });
      createRepostMock.mockResolvedValueOnce({ acknowledged: true });

      const result = await repostThread(threadId.toString());

      expect(createRepostMock).toHaveBeenCalledWith(userId, threadId);
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@rakesh");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@alice/thread/pub_1");
      expect(result).toEqual({
        success: true,
        message: "Thread reposted successfully.",
      });
    });

    it("skips thread detail revalidation when author is missing and handles unexpected errors", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_1" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: userId,
        username: "rakesh",
      });
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        publicId: "pub_1",
        parentId: null,
        author: null,
      });
      createRepostMock.mockResolvedValueOnce({ acknowledged: true });

      const okResult = await repostThread(threadId.toString());
      expect(okResult.success).toBe(true);
      expect(revalidatePathMock).toHaveBeenCalledTimes(2);

      authMock.mockRejectedValueOnce(new Error("Auth failed"));
      const errResult = await repostThread(threadId.toString());
      expect(errResult).toEqual({
        success: false,
        message: "Unable to repost this thread. Please try again.",
      });
    });
  });

  describe("unrepostThread", () => {
    it("returns context errors when unauthenticated", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      expect(await unrepostThread(threadId.toString())).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });
      expect(deleteRepostMock).not.toHaveBeenCalled();
    });

    it("removes a repost even if the author later became private and revalidates paths", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_1" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: userId,
        username: "rakesh",
      });
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        publicId: "pub_1",
        parentId: null,
        author: { username: "alice", isPrivate: true },
      });
      deleteRepostMock.mockResolvedValueOnce({ deletedCount: 1 });

      const result = await unrepostThread(threadId.toString());

      expect(deleteRepostMock).toHaveBeenCalledWith(userId, threadId);
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@rakesh");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@alice/thread/pub_1");
      expect(result).toEqual({
        success: true,
        message: "Repost removed successfully.",
      });
    });

    it("handles missing author and unexpected errors gracefully", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_1" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: userId,
        username: "rakesh",
      });
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        publicId: "pub_1",
        parentId: null,
        author: null,
      });
      deleteRepostMock.mockResolvedValueOnce({ deletedCount: 1 });

      const okResult = await unrepostThread(threadId.toString());
      expect(okResult.success).toBe(true);
      expect(revalidatePathMock).toHaveBeenCalledTimes(2);

      authMock.mockRejectedValueOnce(new Error("DB error"));
      expect(await unrepostThread(threadId.toString())).toEqual({
        success: false,
        message: "Unable to remove this repost. Please try again.",
      });
    });
  });
});
