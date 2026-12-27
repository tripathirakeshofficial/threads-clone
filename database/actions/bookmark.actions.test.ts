import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  bookmarkUpdateOneMock,
  bookmarkDeleteOneMock,
  bookmarkFindMock,
  leanMock,
  sortMock,
  limitMock,
  populateMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  bookmarkUpdateOneMock: vi.fn(),
  bookmarkDeleteOneMock: vi.fn(),
  bookmarkFindMock: vi.fn(),
  leanMock: vi.fn(),
  sortMock: vi.fn(),
  limitMock: vi.fn(),
  populateMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/bookmark.model", () => ({
  default: {
    updateOne: bookmarkUpdateOneMock,
    deleteOne: bookmarkDeleteOneMock,
    find: bookmarkFindMock,
  },
}));

import {
  createBookmark,
  deleteBookmark,
  getBookmarkedThreadIds,
  getPaginatedBookmarkedThreads,
} from "@/database/actions/bookmark.actions";

describe("database/actions/bookmark.actions", () => {
  const userId = new Types.ObjectId();
  const threadId1 = new Types.ObjectId();
  const threadId2 = new Types.ObjectId();
  const bookmarkId1 = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    bookmarkFindMock.mockReturnValue({
      lean: leanMock,
      sort: sortMock,
    });
    sortMock.mockReturnValue({ limit: limitMock });
    limitMock.mockReturnValue({ populate: populateMock });
    populateMock.mockReturnValue({ lean: leanMock });
  });

  it("createBookmark upserts with $setOnInsert", async () => {
    bookmarkUpdateOneMock.mockResolvedValueOnce({ upsertedCount: 1 });

    const res = await createBookmark(userId, threadId1);

    expect(bookmarkUpdateOneMock).toHaveBeenCalledWith(
      { userId, threadId: threadId1 },
      { $setOnInsert: { userId, threadId: threadId1 } },
      { upsert: true },
    );
    expect(res).toEqual({ upsertedCount: 1 });
  });

  it("deleteBookmark removes the user/thread bookmark", async () => {
    bookmarkDeleteOneMock.mockResolvedValueOnce({ deletedCount: 1 });

    const res = await deleteBookmark(userId, threadId1);

    expect(bookmarkDeleteOneMock).toHaveBeenCalledWith({
      userId,
      threadId: threadId1,
    });
    expect(res).toEqual({ deletedCount: 1 });
  });

  it("getBookmarkedThreadIds returns [] for empty threadIds and mapped IDs otherwise", async () => {
    expect(await getBookmarkedThreadIds(userId, [])).toEqual([]);
    expect(bookmarkFindMock).not.toHaveBeenCalled();

    leanMock.mockResolvedValueOnce([
      { threadId: threadId1 },
      { threadId: threadId2 },
    ]);
    const ids = await getBookmarkedThreadIds(userId, [threadId1, threadId2]);
    expect(ids).toEqual([String(threadId1), String(threadId2)]);
  });

  it("getPaginatedBookmarkedThreads filters out null/authorless threads and computes nextCursor", async () => {
    const d1 = new Date("2026-12-26T12:00:00.000Z");
    const d2 = new Date("2026-12-26T11:00:00.000Z");
    const threadObj1 = {
      _id: threadId1,
      text: "Saved",
      author: { username: "alice" },
    };
    const threadObj2 = { _id: threadId2, text: "Orphan", author: null };

    leanMock.mockResolvedValueOnce([
      { _id: bookmarkId1, createdAt: d1, threadId: threadObj1 },
      { _id: new Types.ObjectId(), createdAt: d2, threadId: threadObj2 },
      { _id: new Types.ObjectId(), createdAt: d2, threadId: null },
    ]);

    const res = await getPaginatedBookmarkedThreads(userId, {
      limit: 2,
      cursor: { createdAt: d1.toISOString(), id: String(bookmarkId1) },
    });

    expect(res.hasMore).toBe(true);
    expect(res.threads).toEqual([threadObj1]);
    expect(res.nextCursor).toEqual({
      createdAt: d2.toISOString(),
      id: expect.any(String),
    });
  });

  it("ignores invalid cursor dates or ObjectIds and handles default/clamped limits", async () => {
    leanMock.mockResolvedValueOnce([]);

    const invalidDateRes = await getPaginatedBookmarkedThreads(userId, {
      limit: 0,
      cursor: { createdAt: "not-a-date", id: String(bookmarkId1) },
    });

    expect(bookmarkFindMock).toHaveBeenCalledWith({ userId });
    expect(limitMock).toHaveBeenCalledWith(2);
    expect(invalidDateRes).toEqual({
      threads: [],
      nextCursor: null,
      hasMore: false,
    });

    leanMock.mockResolvedValueOnce([]);

    const invalidIdRes = await getPaginatedBookmarkedThreads(userId, {
      limit: 100,
      cursor: {
        createdAt: new Date("2026-12-26T12:00:00.000Z").toISOString(),
        id: "bad-id",
      },
    });

    expect(bookmarkFindMock).toHaveBeenCalledWith({ userId });
    expect(limitMock).toHaveBeenCalledWith(31);
    expect(invalidIdRes).toEqual({
      threads: [],
      nextCursor: null,
      hasMore: false,
    });

    leanMock.mockResolvedValueOnce([]);
    const defaultRes = await getPaginatedBookmarkedThreads(userId);
    expect(limitMock).toHaveBeenCalledWith(11);
    expect(defaultRes.hasMore).toBe(false);
  });
});
