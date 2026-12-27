import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  createBookmarkMock,
  deleteBookmarkMock,
  getPaginatedBookmarkedThreadsMock,
  getThreadByIdMock,
  getUserByClerkIdMock,
  buildThreadCardDataMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  createBookmarkMock: vi.fn(),
  deleteBookmarkMock: vi.fn(),
  getPaginatedBookmarkedThreadsMock: vi.fn(),
  getThreadByIdMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: authMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@/database/actions/bookmark.actions", () => ({
  createBookmark: createBookmarkMock,
  deleteBookmark: deleteBookmarkMock,
  getPaginatedBookmarkedThreads: getPaginatedBookmarkedThreadsMock,
}));
vi.mock("@/database/actions/thread.actions", () => ({
  getThreadById: getThreadByIdMock,
}));
vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));
vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

import {
  bookmarkThread,
  fetchMoreBookmarkedThreads,
  unbookmarkThread,
} from "@/lib/actions/bookmark.actions";

describe("lib/actions/bookmark.actions", () => {
  const dbUserId = new Types.ObjectId();
  const threadId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates auth, threadId format, user, and thread for bookmarkThread & unbookmarkThread", async () => {
    authMock.mockResolvedValueOnce({ userId: null });
    expect(await bookmarkThread(String(threadId))).toEqual({
      success: false,
      message: "Unauthorized. Please sign in again.",
    });

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    expect(await bookmarkThread("not-24-hex")).toEqual({
      success: false,
      message: "Invalid thread ID.",
    });

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);
    getThreadByIdMock.mockResolvedValueOnce({ _id: threadId });
    expect(await bookmarkThread(String(threadId))).toEqual({
      success: false,
      message: "User profile not found. Please complete onboarding.",
    });

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: dbUserId });
    getThreadByIdMock.mockResolvedValueOnce(null);
    expect(await unbookmarkThread(String(threadId))).toEqual({
      success: false,
      message: "Thread not found.",
    });
  });

  it("bookmarks and unbookmarks threads, revalidating paths", async () => {
    authMock.mockResolvedValue({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValue({ _id: dbUserId });
    getThreadByIdMock.mockResolvedValue({ _id: threadId });

    const saved = await bookmarkThread(String(threadId));
    expect(saved).toEqual({ success: true, message: "Thread saved." });
    expect(createBookmarkMock).toHaveBeenCalledWith(dbUserId, threadId);
    expect(revalidatePathMock).toHaveBeenCalledWith("/saved");

    const removed = await unbookmarkThread(String(threadId));
    expect(removed).toEqual({ success: true, message: "Removed from saved." });
    expect(deleteBookmarkMock).toHaveBeenCalledWith(dbUserId, threadId);
  });

  it("handles errors gracefully in bookmarkThread and unbookmarkThread", async () => {
    authMock.mockResolvedValue({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValue({ _id: dbUserId });
    getThreadByIdMock.mockResolvedValue({ _id: threadId });
    createBookmarkMock.mockRejectedValueOnce(new Error("DB error"));
    deleteBookmarkMock.mockRejectedValueOnce(new Error("DB error"));

    expect(await bookmarkThread(String(threadId))).toEqual({
      success: false,
      message: "Unable to save this thread. Please try again.",
    });
    expect(await unbookmarkThread(String(threadId))).toEqual({
      success: false,
      message: "Unable to remove this thread from saved. Please try again.",
    });
  });

  it("fetchMoreBookmarkedThreads handles unauthenticated, missing user, success, and error", async () => {
    const cursor = { createdAt: "2026-12-26T12:00:00.000Z", id: "b1" };

    authMock.mockResolvedValueOnce({ userId: null });
    expect(await fetchMoreBookmarkedThreads(cursor)).toEqual({
      success: false,
      threads: [],
      nextCursor: null,
      hasMore: false,
    });

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);
    expect(await fetchMoreBookmarkedThreads(cursor)).toEqual({
      success: false,
      threads: [],
      nextCursor: null,
      hasMore: false,
    });

    const rawThreads = [{ _id: threadId }];
    const cardThreads = [{ id: String(threadId) }];
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: dbUserId });
    getPaginatedBookmarkedThreadsMock.mockResolvedValueOnce({
      threads: rawThreads,
      nextCursor: null,
      hasMore: false,
    });
    buildThreadCardDataMock.mockResolvedValueOnce(cardThreads);

    expect(await fetchMoreBookmarkedThreads(cursor, 5)).toEqual({
      success: true,
      threads: cardThreads,
      nextCursor: null,
      hasMore: false,
    });

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockRejectedValueOnce(new Error("boom"));
    expect(await fetchMoreBookmarkedThreads(cursor)).toEqual({
      success: false,
      threads: [],
      nextCursor: null,
      hasMore: false,
    });
  });
});
