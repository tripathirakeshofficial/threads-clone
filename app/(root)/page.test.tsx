import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  getUserByClerkIdMock,
  getUserContentPreferencesMock,
  getPaginatedFeedThreadsMock,
  getJoinedCommunitiesByUserIdMock,
  followFindMock,
  followSelectMock,
  followLeanMock,
  buildThreadCardDataMock,
  homeComposerTriggerMock,
  infiniteThreadFeedMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getUserContentPreferencesMock: vi.fn(),
  getPaginatedFeedThreadsMock: vi.fn(),
  getJoinedCommunitiesByUserIdMock: vi.fn(),
  followFindMock: vi.fn(),
  followSelectMock: vi.fn(),
  followLeanMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
  homeComposerTriggerMock: vi.fn(),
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

vi.mock("@/database/actions/settings.actions", () => ({
  DEFAULT_CONTENT_PREFERENCES: {
    defaultFeed: "for_you",
    hideSensitiveMedia: false,
    hiddenWords: [],
  },
  getUserContentPreferences: getUserContentPreferencesMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getPaginatedFeedThreads: getPaginatedFeedThreadsMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getJoinedCommunitiesByUserId: getJoinedCommunitiesByUserIdMock,
}));

vi.mock("@/database/models/follow.model", () => ({
  default: {
    find: followFindMock,
  },
}));

vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

vi.mock("@/components/threads/HomeComposerTrigger", () => ({
  default: homeComposerTriggerMock,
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
    followFindMock.mockReturnValue({ select: followSelectMock });
    followSelectMock.mockReturnValue({ lean: followLeanMock });
    followLeanMock.mockResolvedValue([]);

    getUserContentPreferencesMock.mockResolvedValue({
      defaultFeed: "for_you",
      hideSensitiveMedia: false,
      hiddenWords: [],
    });
    getJoinedCommunitiesByUserIdMock.mockResolvedValue([]);
    homeComposerTriggerMock.mockImplementation(() => (
      <div data-testid="home-composer-trigger" />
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

  it("renders HomeComposerTrigger and empty-state copy when there are no threads", async () => {
    const joinedCommunities = [
      { id: "c1", publicId: "devs", name: "Developers" },
    ];
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
      image: "",
    });
    getPaginatedFeedThreadsMock.mockResolvedValueOnce({
      threads: [],
      nextCursor: null,
      hasMore: false,
    });
    getJoinedCommunitiesByUserIdMock.mockResolvedValueOnce(joinedCommunities);
    buildThreadCardDataMock.mockResolvedValueOnce([]);

    render(await Home());

    expect(getPaginatedFeedThreadsMock).toHaveBeenCalledWith({
      limit: 10,
      excludeAuthorId: "user_1",
      authorIds: null,
      hiddenWords: [],
    });
    expect(getJoinedCommunitiesByUserIdMock).toHaveBeenCalledWith("user_1");
    expect(buildThreadCardDataMock).toHaveBeenCalledWith([], "user_1");
    expect(screen.getByTestId("home-composer-trigger")).toBeInTheDocument();
    expect(homeComposerTriggerMock.mock.calls[0][0]).toEqual({
      authorId: "user_1",
      authorUsername: "alice_dev",
      authorImage: "",
      joinedCommunities,
    });
    expect(
      screen.getByText("No threads yet. Be the first to post!"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("thread-card")).not.toBeInTheDocument();
    expect(infiniteThreadFeedMock.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        initialThreads: [],
        initialNextCursor: null,
        initialHasMore: false,
        pageSize: 10,
        hideSensitiveMedia: false,
      }),
    );
  });

  it("renders transformed feed threads via InfiniteThreadFeed", async () => {
    const rawThreads = [{ _id: "t1" }, { _id: "t2" }];
    const cardData = [
      { id: "t1", text: "First thread" },
      { id: "t2", text: "Second thread" },
    ];
    const nextCursor = { createdAt: "2026-12-24T00:00:00.000Z", id: "t2" };

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
      image: "https://img.clerk.com/alice.png",
    });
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
      authorIds: null,
      hiddenWords: [],
    });
    expect(buildThreadCardDataMock).toHaveBeenCalledWith(rawThreads, "user_1");
    expect(screen.getAllByTestId("thread-card")).toHaveLength(2);
    expect(infiniteThreadFeedMock.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        initialThreads: cardData,
        initialNextCursor: nextCursor,
        initialHasMore: true,
        pageSize: 10,
        hideSensitiveMedia: false,
      }),
    );
    expect(
      screen.queryByText("No threads yet. Be the first to post!"),
    ).not.toBeInTheDocument();
  });

  it("queries active follows and passes authorIds when defaultFeed is following", async () => {
    const followedAuthorIds = ["author_1", "author_2"];
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
      image: "",
    });
    getUserContentPreferencesMock.mockResolvedValueOnce({
      defaultFeed: "following",
      hideSensitiveMedia: true,
      hiddenWords: ["spoiler"],
    });
    followLeanMock.mockResolvedValueOnce(
      followedAuthorIds.map((following) => ({ following })),
    );
    getPaginatedFeedThreadsMock.mockResolvedValueOnce({
      threads: [],
      nextCursor: null,
      hasMore: false,
    });
    buildThreadCardDataMock.mockResolvedValueOnce([]);

    render(await Home());

    expect(followFindMock).toHaveBeenCalledWith({
      follower: "user_1",
      status: "active",
    });
    expect(followSelectMock).toHaveBeenCalledWith("following");
    expect(getPaginatedFeedThreadsMock).toHaveBeenCalledWith({
      limit: 10,
      excludeAuthorId: null,
      authorIds: followedAuthorIds,
      hiddenWords: ["spoiler"],
    });
    expect(infiniteThreadFeedMock.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        hideSensitiveMedia: true,
      }),
    );
  });

  it("falls back to DEFAULT_CONTENT_PREFERENCES when getUserContentPreferences returns null", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
      image: "",
    });
    getUserContentPreferencesMock.mockResolvedValueOnce(null);
    getPaginatedFeedThreadsMock.mockResolvedValueOnce({
      threads: [],
      nextCursor: null,
      hasMore: false,
    });
    buildThreadCardDataMock.mockResolvedValueOnce([]);

    render(await Home());

    expect(followFindMock).not.toHaveBeenCalled();
    expect(getPaginatedFeedThreadsMock).toHaveBeenCalledWith({
      limit: 10,
      excludeAuthorId: "user_1",
      authorIds: null,
      hiddenWords: [],
    });
    expect(infiniteThreadFeedMock.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        hideSensitiveMedia: false,
      }),
    );
  });
});
