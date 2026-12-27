import { render, screen } from "@testing-library/react";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  getUserByClerkIdMock,
  getPaginatedBookmarkedThreadsMock,
  buildThreadCardDataMock,
  infiniteSavedFeedMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getPaginatedBookmarkedThreadsMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
  infiniteSavedFeedMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: currentUserMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/bookmark.actions", () => ({
  getPaginatedBookmarkedThreads: getPaginatedBookmarkedThreadsMock,
}));

vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

vi.mock("@/components/threads/InfiniteSavedFeed", () => ({
  default: infiniteSavedFeedMock,
}));

import SavedPage from "@/app/(root)/saved/page";

describe("app/(root)/saved/page", () => {
  const dbUserId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
    infiniteSavedFeedMock.mockImplementation(() => (
      <div data-testid="infinite-saved-feed" />
    ));
  });

  it("redirects to /sign-in when unauthenticated", async () => {
    currentUserMock.mockResolvedValueOnce(null);

    await expect(SavedPage()).rejects.toThrow("REDIRECT:/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects to /onboarding when DB user is missing", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(SavedPage()).rejects.toThrow("REDIRECT:/onboarding");
    expect(getPaginatedBookmarkedThreadsMock).not.toHaveBeenCalled();
  });

  it("fetches paginated bookmarks, builds card data, and renders InfiniteSavedFeed", async () => {
    const rawThreads = [{ _id: new Types.ObjectId(), text: "Saved post" }];
    const cardData = [{ id: "t1", text: "Saved post" }];
    const nextCursor = {
      createdAt: "2026-12-26T10:00:00.000Z",
      id: "bm_1",
    };

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: dbUserId });
    getPaginatedBookmarkedThreadsMock.mockResolvedValueOnce({
      threads: rawThreads,
      nextCursor,
      hasMore: true,
    });
    buildThreadCardDataMock.mockResolvedValueOnce(cardData);

    render(await SavedPage());

    expect(
      screen.getByRole("heading", { level: 1, name: "Saved" }),
    ).toBeInTheDocument();
    expect(getPaginatedBookmarkedThreadsMock).toHaveBeenCalledWith(dbUserId, {
      limit: 10,
    });
    expect(buildThreadCardDataMock).toHaveBeenCalledWith(rawThreads, dbUserId);
    expect(screen.getByTestId("infinite-saved-feed")).toBeInTheDocument();
    expect(infiniteSavedFeedMock.mock.calls[0]?.[0]).toEqual({
      initialThreads: cardData,
      initialNextCursor: nextCursor,
      initialHasMore: true,
      pageSize: 10,
    });
  });
});
