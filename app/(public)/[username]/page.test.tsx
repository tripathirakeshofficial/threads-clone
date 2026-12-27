import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  notFoundMock,
  getUserByUsernameMock,
  getUserByClerkIdMock,
  getUserThreadsMock,
  getUserThreadCountMock,
  getThreadsByIdsMock,
  getUserRepostRecordsMock,
  getFollowStateMock,
  getFollowersListMock,
  getFollowingListMock,
  getPendingFollowRequestsMock,
  buildThreadCardDataMock,
  threadComposerMock,
  threadCardMock,
  editProfileModalMock,
  followButtonMock,
  followListModalMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  notFoundMock: vi.fn(),
  getUserByUsernameMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getUserThreadsMock: vi.fn(),
  getUserThreadCountMock: vi.fn(),
  getThreadsByIdsMock: vi.fn(),
  getUserRepostRecordsMock: vi.fn(),
  getFollowStateMock: vi.fn(),
  getFollowersListMock: vi.fn(),
  getFollowingListMock: vi.fn(),
  getPendingFollowRequestsMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
  threadComposerMock: vi.fn(),
  threadCardMock: vi.fn(),
  editProfileModalMock: vi.fn(),
  followButtonMock: vi.fn(),
  followListModalMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("next/image", () => ({
  default: ({
    priority,
    alt,
    ...props
  }: {
    priority?: boolean;
    alt: string;
    src: string;
    width?: number;
    height?: number;
    className?: string;
  }) => (
    <img alt={alt} data-priority={priority ? "true" : "false"} {...props} />
  ),
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByUsername: getUserByUsernameMock,
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getUserThreads: getUserThreadsMock,
  getUserThreadCount: getUserThreadCountMock,
  getThreadsByIds: getThreadsByIdsMock,
}));

vi.mock("@/database/actions/repost.actions", () => ({
  getUserRepostRecords: getUserRepostRecordsMock,
}));

vi.mock("@/database/actions/follow.actions", () => ({
  getFollowState: getFollowStateMock,
  getFollowersList: getFollowersListMock,
  getFollowingList: getFollowingListMock,
  getPendingFollowRequests: getPendingFollowRequestsMock,
}));

vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

vi.mock("@/components/forms/ThreadComposer", () => ({
  default: threadComposerMock,
}));

vi.mock("@/components/threads/ThreadCard", () => ({
  default: threadCardMock,
}));

vi.mock("@/components/profile/EditProfileModal", () => ({
  default: editProfileModalMock,
}));

vi.mock("@/components/profile/FollowButton", () => ({
  default: followButtonMock,
}));

vi.mock("@/components/profile/FollowListModal", () => ({
  default: followListModalMock,
}));

import ProfilePage from "@/app/(public)/[username]/page";

const makeObjectId = (value: string) => ({ toString: () => value });

const baseProfile = {
  _id: makeObjectId("user_profile_1"),
  name: "Alice Doe",
  username: "alice_dev",
  bio: "Building things with Next.js",
  image: "https://img.clerk.com/alice.png",
  isPrivate: false,
};

describe("app/(public)/[username]/page", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    notFoundMock.mockImplementation(() => {
      throw new Error("NEXT_NOT_FOUND");
    });
    authMock.mockResolvedValue({ userId: null });
    getUserByClerkIdMock.mockResolvedValue(null);
    getUserThreadsMock.mockResolvedValue([]);
    getUserThreadCountMock.mockResolvedValue(0);
    getThreadsByIdsMock.mockResolvedValue([]);
    getUserRepostRecordsMock.mockResolvedValue({ items: [], isNext: false });
    getFollowStateMock.mockResolvedValue({
      status: "none",
      followersCount: 0,
      followingCount: 0,
      pendingRequestsCount: 0,
    });
    getFollowersListMock.mockResolvedValue([]);
    getFollowingListMock.mockResolvedValue([]);
    getPendingFollowRequestsMock.mockResolvedValue([]);
    buildThreadCardDataMock.mockResolvedValue([]);
    threadComposerMock.mockImplementation(() => (
      <div data-testid="thread-composer" />
    ));
    threadCardMock.mockImplementation(
      ({ id, text }: { id: string; text?: string }) => (
        <article data-testid="thread-card" data-id={id}>
          {text}
        </article>
      ),
    );
    editProfileModalMock.mockImplementation(() => (
      <div data-testid="edit-profile-modal" />
    ));
    followButtonMock.mockImplementation(() => (
      <div data-testid="follow-button" />
    ));
    followListModalMock.mockImplementation(() => (
      <div data-testid="follow-list-modal" />
    ));
  });

  it("calls notFound when username param has malformed percent-encoding", async () => {
    await expect(
      ProfilePage({ params: Promise.resolve({ username: "%E0%A4%A" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(notFoundMock).toHaveBeenCalledTimes(1);
    expect(getUserByUsernameMock).not.toHaveBeenCalled();
  });

  it.each([
    "alice_dev",
    "@ab",
    `@${"a".repeat(31)}`,
    "@alice-dev",
    "%40alice.dev",
  ])("calls notFound for invalid username format: %s", async (username) => {
    await expect(
      ProfilePage({ params: Promise.resolve({ username }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(notFoundMock).toHaveBeenCalledTimes(1);
    expect(getUserByUsernameMock).not.toHaveBeenCalled();
  });

  it("calls notFound when no matching profile exists", async () => {
    getUserByUsernameMock.mockResolvedValueOnce(null);

    await expect(
      ProfilePage({ params: Promise.resolve({ username: "@unknown_user" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(getUserByUsernameMock).toHaveBeenCalledWith("unknown_user");
    expect(authMock).not.toHaveBeenCalled();
    expect(getUserThreadsMock).not.toHaveBeenCalled();
  });

  it("decodes username, lowercases lookup, and renders guest fallback state", async () => {
    getUserByUsernameMock.mockResolvedValueOnce({
      ...baseProfile,
      bio: "",
      image: "",
    });

    render(
      await ProfilePage({
        params: Promise.resolve({ username: "%40Alice_Dev" }),
      }),
    );

    expect(getUserByUsernameMock).toHaveBeenCalledWith("alice_dev");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    expect(buildThreadCardDataMock).toHaveBeenCalledWith([], null);

    expect(
      screen.getByRole("heading", { level: 1, name: "Alice Doe" }),
    ).toBeInTheDocument();
    expect(screen.getByText("@alice_dev")).toBeInTheDocument();
    expect(screen.getByAltText("Alice Doe's profile picture")).toHaveAttribute(
      "src",
      "/assets/profile.svg",
    );
    expect(
      screen.queryByText("Building things with Next.js"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("0").parentElement).toHaveTextContent("0 threads");
    expect(screen.getByText("No threads yet.")).toBeInTheDocument();
    expect(screen.getByTestId("follow-button")).toBeInTheDocument();
    expect(screen.queryByTestId("thread-composer")).not.toBeInTheDocument();
  });

  it("renders singular thread count and null viewer when Clerk user has no DB profile", async () => {
    const rawThreads = [{ _id: "t1" }];
    const cardData = [{ id: "t1", text: "First thread" }];

    getUserByUsernameMock.mockResolvedValueOnce(baseProfile);
    authMock.mockResolvedValueOnce({ userId: "clerk_new" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);
    getUserThreadsMock.mockResolvedValueOnce(rawThreads);
    getUserThreadCountMock.mockResolvedValueOnce(1);
    buildThreadCardDataMock.mockResolvedValueOnce(cardData);

    render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
      }),
    );

    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_new");
    expect(buildThreadCardDataMock).toHaveBeenCalledWith(rawThreads, null);
    expect(screen.getByText("1").parentElement).toHaveTextContent("1 thread");
    expect(screen.getByTestId("thread-card")).toHaveTextContent("First thread");
    expect(threadCardMock.mock.calls[0][0]).toEqual(cardData[0]);
    expect(screen.queryByTestId("thread-composer")).not.toBeInTheDocument();
  });

  it("renders bio, avatar, plural count, and thread cards for a signed-in non-owner", async () => {
    const viewerId = makeObjectId("user_viewer_2");
    const rawThreads = [{ _id: "t1" }, { _id: "t2" }];
    const cardData = [
      { id: "t1", text: "Thread one" },
      { id: "t2", text: "Thread two" },
    ];

    getUserByUsernameMock.mockResolvedValueOnce(baseProfile);
    authMock.mockResolvedValueOnce({ userId: "clerk_viewer" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: viewerId });
    getUserThreadsMock.mockResolvedValueOnce(rawThreads);
    getUserThreadCountMock.mockResolvedValueOnce(2);
    buildThreadCardDataMock.mockResolvedValueOnce(cardData);

    render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
      }),
    );

    expect(buildThreadCardDataMock).toHaveBeenCalledWith(rawThreads, viewerId);
    expect(screen.getByAltText("Alice Doe's profile picture")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );
    expect(
      screen.getByText("Building things with Next.js"),
    ).toBeInTheDocument();
    expect(screen.getByText("2").parentElement).toHaveTextContent("2 threads");
    expect(screen.getAllByTestId("thread-card")).toHaveLength(2);
    expect(screen.queryByTestId("thread-composer")).not.toBeInTheDocument();
  });

  it("renders ThreadComposer, EditProfileModal, and owner empty state when viewer matches profile", async () => {
    const ownerId = makeObjectId("user_profile_1");

    getUserByUsernameMock.mockResolvedValueOnce(baseProfile);
    authMock.mockResolvedValueOnce({ userId: "clerk_owner" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: ownerId });
    getUserThreadsMock.mockResolvedValueOnce([]);
    getUserThreadCountMock.mockResolvedValueOnce(0);
    buildThreadCardDataMock.mockResolvedValueOnce([]);

    render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
      }),
    );

    expect(buildThreadCardDataMock).toHaveBeenCalledWith([], ownerId);
    expect(screen.getByTestId("edit-profile-modal")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Account settings" }),
    ).toHaveAttribute("href", "/settings");
    expect(screen.getByTestId("thread-composer")).toBeInTheDocument();
    expect(
      screen.getByText("You haven't posted any threads yet."),
    ).toBeInTheDocument();
  });

  it("hydrates reposts in order, filters out private/missing authors, and attaches repostedBy on the Reposts tab", async () => {
    const viewerId = makeObjectId("user_viewer_2");
    const t1Id = makeObjectId("t1");
    const t2Id = makeObjectId("t2");
    const t3Id = makeObjectId("t3");
    const repostedAt1 = new Date("2026-12-25T10:00:00.000Z");
    const repostedAt2 = new Date("2026-12-25T09:00:00.000Z");
    const repostedAt3 = new Date("2026-12-25T08:00:00.000Z");

    const publicThread = {
      _id: t1Id,
      text: "Public reposted thread",
      createdAt: new Date("2026-12-24T10:00:00.000Z"),
      author: { name: "Bob", username: "bob", isPrivate: false },
    };
    const privateThread = {
      _id: t2Id,
      text: "Private author thread",
      author: { name: "Secret", username: "secret", isPrivate: true },
    };

    getUserByUsernameMock.mockResolvedValueOnce(baseProfile);
    authMock.mockResolvedValueOnce({ userId: "clerk_viewer" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: viewerId });
    getUserRepostRecordsMock.mockResolvedValueOnce({
      items: [
        { threadId: t1Id, createdAt: repostedAt1 },
        { threadId: t2Id, createdAt: repostedAt2 },
        { threadId: t3Id, createdAt: repostedAt3 },
      ],
      isNext: false,
    });
    getThreadsByIdsMock.mockResolvedValueOnce([privateThread, publicThread]);
    buildThreadCardDataMock.mockResolvedValueOnce([
      {
        id: "t1",
        text: "Public reposted thread",
        createdAt: publicThread.createdAt,
      },
    ]);

    render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
        searchParams: Promise.resolve({ tab: "reposts" }),
      }),
    );

    expect(getUserRepostRecordsMock).toHaveBeenCalledWith(
      baseProfile._id,
      1,
      20,
    );
    expect(getThreadsByIdsMock).toHaveBeenCalledWith([t1Id, t2Id, t3Id]);
    expect(buildThreadCardDataMock).toHaveBeenCalledWith(
      [publicThread],
      viewerId,
    );
    expect(screen.getAllByTestId("thread-card")).toHaveLength(1);
    expect(threadCardMock.mock.calls[0][0]).toEqual({
      id: "t1",
      text: "Public reposted thread",
      createdAt: publicThread.createdAt,
      repostedBy: {
        name: "Alice Doe",
        username: "alice_dev",
        repostedAt: repostedAt1,
      },
    });
  });

  it("renders empty state on the Reposts tab for owners and visitors", async () => {
    const ownerId = makeObjectId("user_profile_1");

    getUserByUsernameMock.mockResolvedValueOnce(baseProfile);
    authMock.mockResolvedValueOnce({ userId: "clerk_owner" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: ownerId });
    getUserRepostRecordsMock.mockResolvedValueOnce({
      items: [],
      isNext: false,
    });

    const { unmount } = render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
        searchParams: Promise.resolve({ tab: "reposts" }),
      }),
    );

    expect(getThreadsByIdsMock).not.toHaveBeenCalled();
    expect(
      screen.getByText("You haven't reposted any threads yet."),
    ).toBeInTheDocument();

    unmount();

    getUserByUsernameMock.mockResolvedValueOnce(baseProfile);
    authMock.mockResolvedValueOnce({ userId: null });
    getUserRepostRecordsMock.mockResolvedValueOnce({
      items: [],
      isNext: false,
    });

    render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
        searchParams: Promise.resolve({ tab: "reposts" }),
      }),
    );

    expect(screen.getByText("No reposts yet.")).toBeInTheDocument();
  });

  it("renders private profile lock state for non-followers and pending requesters", async () => {
    const viewerId = makeObjectId("user_viewer_2");

    // Non-follower
    getUserByUsernameMock.mockResolvedValueOnce({
      ...baseProfile,
      isPrivate: true,
    });
    authMock.mockResolvedValueOnce({ userId: "clerk_viewer" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: viewerId });
    getFollowStateMock.mockResolvedValueOnce({
      status: "none",
      followersCount: 5,
      followingCount: 2,
      pendingRequestsCount: 0,
    });

    const { unmount } = render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
      }),
    );

    expect(screen.getByLabelText("Private account")).toBeInTheDocument();
    expect(screen.getByText("This profile is private")).toBeInTheDocument();
    expect(
      screen.getByText("Follow this account to see their threads."),
    ).toBeInTheDocument();
    expect(getUserThreadsMock).not.toHaveBeenCalled();

    unmount();

    // Pending requester
    getUserByUsernameMock.mockResolvedValueOnce({
      ...baseProfile,
      isPrivate: true,
    });
    authMock.mockResolvedValueOnce({ userId: "clerk_viewer" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: viewerId });
    getFollowStateMock.mockResolvedValueOnce({
      status: "pending",
      followersCount: 5,
      followingCount: 2,
      pendingRequestsCount: 0,
    });

    render(
      await ProfilePage({
        params: Promise.resolve({ username: "@alice_dev" }),
      }),
    );

    expect(
      screen.getByText("Your follow request is pending approval."),
    ).toBeInTheDocument();
  });
});
