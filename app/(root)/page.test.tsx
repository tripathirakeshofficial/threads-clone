import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  getUserByClerkIdMock,
  getPaginatedFeedThreadsMock,
  buildThreadCardDataMock,
  threadComposerMock,
  infiniteThreadFeedMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getPaginatedFeedThreadsMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
  threadComposerMock: vi.fn(),
  infiniteThreadFeedMock: vi.fn(),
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

vi.mock("@/database/actions/thread.actions", () => ({
  getPaginatedFeedThreads: getPaginatedFeedThreadsMock,
}));

vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

vi.mock("@/components/forms/ThreadComposer", () => ({
  default: threadComposerMock,
}));

vi.mock("@/components/threads/InfiniteThreadFeed", () => ({
  default: infiniteThreadFeedMock,
}));

import Home from "@/app/(root)/page";

describe("app/(root)/page", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    threadComposerMock.mockImplementation(() => (
      <div data-testid="thread-composer" />
    ));
    infiniteThreadFeedMock.mockImplementation(
      ({
        initialThreads,
      }: {
        initialThreads: { id: string; text?: string }[];
      }) => (
        <div data-testid="infinite-thread-feed">
          {initialThreads.length === 0 ? (
            <p>No threads yet. Be the first to post!</p>
          ) : (
            initialThreads.map((thread) => (
              <article
                key={thread.id}
                data-testid="thread-card"
                data-id={thread.id}
              >
                {thread.text}
              </article>
            ))
          )}
        </div>
      ),
    );
  });

  it("redirects signed-out visitors to /sign-in", async () => {
    currentUserMock.mockResolvedValueOnce(null);

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT:/sign-in");
    expect(redirectMock).toHaveBeenCalledWith("/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects users without a database profile to /onboarding", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT:/onboarding");
    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_1");
    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
    expect(getPaginatedFeedThreadsMock).not.toHaveBeenCalled();
  });

  it("renders the composer and empty-state copy when there are no threads", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getPaginatedFeedThreadsMock.mockResolvedValueOnce({
      threads: [],
      nextCursor: null,
      hasMore: false,
    });
    buildThreadCardDataMock.mockResolvedValueOnce([]);

    render(await Home());

    expect(getPaginatedFeedThreadsMock).toHaveBeenCalledWith({
      limit: 10,
      excludeAuthorId: "user_1",
    });
    expect(buildThreadCardDataMock).toHaveBeenCalledWith([], "user_1");
    expect(
      screen.getByRole("heading", { level: 1, name: "Home" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("thread-composer")).toBeInTheDocument();
    expect(
      screen.getByText("No threads yet. Be the first to post!"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("thread-card")).not.toBeInTheDocument();
    expect(infiniteThreadFeedMock.mock.calls[0][0]).toEqual({
      initialThreads: [],
      initialNextCursor: null,
      initialHasMore: false,
      pageSize: 10,
    });
  });

  it("renders transformed feed threads via InfiniteThreadFeed", async () => {
    const rawThreads = [{ _id: "t1" }, { _id: "t2" }];
    const cardData = [
      { id: "t1", text: "First thread" },
      { id: "t2", text: "Second thread" },
    ];
    const nextCursor = { createdAt: "2026-12-24T00:00:00.000Z", id: "t2" };

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getPaginatedFeedThreadsMock.mockResolvedValueOnce({
      threads: rawThreads,
      nextCursor,
      hasMore: true,
    });
    buildThreadCardDataMock.mockResolvedValueOnce(cardData);

    render(await Home());

    expect(getPaginatedFeedThreadsMock).toHaveBeenCalledWith({
      limit: 10,
      excludeAuthorId: "user_1",
    });
    expect(buildThreadCardDataMock).toHaveBeenCalledWith(rawThreads, "user_1");
    expect(screen.getAllByTestId("thread-card")).toHaveLength(2);
    expect(infiniteThreadFeedMock.mock.calls[0][0]).toEqual({
      initialThreads: cardData,
      initialNextCursor: nextCursor,
      initialHasMore: true,
      pageSize: 10,
    });
    expect(
      screen.queryByText("No threads yet. Be the first to post!"),
    ).not.toBeInTheDocument();
  });
});
