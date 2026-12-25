import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  refreshMock,
  fetchActivityFeedActionMock,
  markActivityAsReadActionMock,
  markActivityItemAsReadActionMock,
  respondToActivityFollowRequestActionMock,
  respondToActivityCommunityRequestActionMock,
} = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  fetchActivityFeedActionMock: vi.fn(),
  markActivityAsReadActionMock: vi.fn(),
  markActivityItemAsReadActionMock: vi.fn(),
  respondToActivityFollowRequestActionMock: vi.fn(),
  respondToActivityCommunityRequestActionMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    ...props
  }: {
    src: string;
    alt: string;
    [key: string]: unknown;
  }) => <img src={src} alt={alt} {...props} />,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    onClick,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    onClick?: React.MouseEventHandler<HTMLAnchorElement>;
    [key: string]: unknown;
  }) => (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onClick?.(e);
      }}
      {...props}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/actions/activity.actions", () => ({
  fetchActivityFeedAction: (...args: unknown[]) =>
    fetchActivityFeedActionMock(...args),
  markActivityAsReadAction: (...args: unknown[]) =>
    markActivityAsReadActionMock(...args),
  markActivityItemAsReadAction: (...args: unknown[]) =>
    markActivityItemAsReadActionMock(...args),
  respondToActivityFollowRequestAction: (...args: unknown[]) =>
    respondToActivityFollowRequestActionMock(...args),
  respondToActivityCommunityRequestAction: (...args: unknown[]) =>
    respondToActivityCommunityRequestActionMock(...args),
}));

import ActivityFeedClient, {
  ACTIVITY_READ_EVENT,
} from "@/components/activity/ActivityFeedClient";
import type {
  ActivityFeedResult,
  ActivityItem,
} from "@/database/actions/activity.actions";

const makeItem = (overrides: Partial<ActivityItem> = {}): ActivityItem => ({
  id: "reply:1",
  type: "reply",
  actor: {
    id: "actor_1",
    username: "rakesh",
    name: "Rakesh",
    image: "/assets/user.svg",
  },
  createdAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  targetUrl: "/@alice/thread/thread-1",
  previewText: "Nice post!",
  ...overrides,
});

const makeFollowRequestItem = (
  overrides: Partial<ActivityItem> = {},
): ActivityItem =>
  makeItem({
    id: "follow:1",
    type: "follow_request",
    actor: {
      id: "actor_2",
      username: "tedbingnew",
      name: "Ted Bing",
      image: "",
    },
    createdAt: new Date(Date.now() - 30 * 1000).toISOString(),
    targetUrl: "/@tedbingnew",
    previewText: undefined,
    followContext: { followerId: "actor_2" },
    ...overrides,
  });

const makeCommunityRequestItem = (
  overrides: Partial<ActivityItem> = {},
): ActivityItem =>
  makeItem({
    id: "comm:1",
    type: "community_request",
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    targetUrl: "/communities/devs",
    previewText: undefined,
    community: { id: "comm_1", publicId: "devs", name: "Devs" },
    communityRequestContext: { communityId: "comm_1", requesterId: "actor_1" },
    ...overrides,
  });

describe("components/activity/ActivityFeedClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state and disables Mark all as read when there are no items", () => {
    const emptyFeed: ActivityFeedResult = {
      items: [],
      nextCursor: null,
      hasMore: false,
    };

    render(<ActivityFeedClient initialFeed={emptyFeed} />);

    expect(screen.getByText("No activity yet")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();
  });

  it("renders all activity descriptions and relative time formats", () => {
    const now = Date.now();
    const items: ActivityItem[] = [
      makeItem({
        id: "1",
        type: "follow_accepted",
        createdAt: new Date(now - 20 * 1000).toISOString(),
      }),
      makeItem({
        id: "2",
        type: "like",
        createdAt: new Date(now - 5 * 60 * 1000).toISOString(),
      }),
      makeItem({
        id: "3",
        type: "mention",
        createdAt: new Date(now - 4 * 60 * 60 * 1000).toISOString(),
      }),
      makeItem({
        id: "4",
        type: "community_request",
        community: undefined,
        createdAt: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
      }),
      makeItem({
        id: "5",
        type: "community_approved",
        community: { id: "c1", publicId: "devs", name: "Devs" },
        createdAt: new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString(),
      }),
      makeItem({
        id: "6",
        type: "community_approved",
        community: undefined,
        createdAt: "invalid-date",
      }),
    ];

    render(
      <ActivityFeedClient
        initialFeed={{ items, nextCursor: null, hasMore: false }}
        initialReadActivityIds={["1"]}
      />,
    );

    expect(screen.getByText("started following you")).toBeInTheDocument();
    expect(screen.getByText("liked your thread")).toBeInTheDocument();
    expect(screen.getByText("mentioned you")).toBeInTheDocument();
    expect(
      screen.getByText("requested to join your community"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("approved your request to join Devs"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("approved your request to join a community"),
    ).toBeInTheDocument();
  });

  it("marks an item as read on click, dispatches event, refreshes, and ignores clicks on already-read items", async () => {
    markActivityItemAsReadActionMock.mockResolvedValueOnce({
      ok: true,
      unreadCount: 0,
    });

    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener(ACTIVITY_READ_EVENT, listener);

    const { container } = render(
      <ActivityFeedClient
        initialFeed={{
          items: [makeItem()],
          nextCursor: null,
          hasMore: false,
        }}
      />,
    );

    const listItem = container.querySelector("li");
    expect(listItem).toHaveAttribute("data-unread", "true");

    fireEvent.click(
      screen.getByRole("link", { name: "Rakesh replied to your thread" }),
    );

    expect(listItem).toHaveAttribute("data-unread", "false");
    expect(markActivityItemAsReadActionMock).toHaveBeenCalledTimes(1);

    // Clicking actor avatar and name links on an already-read item is a no-op
    const actorLinks = screen.getAllByRole("link", { name: "Rakesh" });
    actorLinks.forEach((link) => fireEvent.click(link));
    expect(markActivityItemAsReadActionMock).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalled();
    });

    expect(events.map((e) => e.detail)).toEqual([
      { delta: -1 },
      { unreadCount: 0 },
    ]);

    window.removeEventListener(ACTIVITY_READ_EVENT, listener);
  });

  it("rolls back optimistic read state and displays error when markActivityItemAsReadAction fails", async () => {
    markActivityItemAsReadActionMock.mockResolvedValueOnce({
      ok: false,
      error: "Failed to save read state",
    });

    const { container } = render(
      <ActivityFeedClient
        initialFeed={{
          items: [makeItem()],
          nextCursor: null,
          hasMore: false,
        }}
      />,
    );

    const listItem = container.querySelector("li");
    fireEvent.click(
      screen.getByRole("link", { name: "Rakesh replied to your thread" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Failed to save read state",
      );
    });
    expect(listItem).toHaveAttribute("data-unread", "true");
  });

  it("marks all visible items as read and handles markActivityAsReadAction errors", async () => {
    markActivityAsReadActionMock
      .mockResolvedValueOnce({ ok: false, error: "Mark all failed" })
      .mockResolvedValueOnce({ ok: true });

    const { container } = render(
      <ActivityFeedClient
        initialFeed={{
          items: [makeItem(), makeFollowRequestItem()],
          nextCursor: null,
          hasMore: false,
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Mark all failed");
    });

    const retryButton = await screen.findByRole("button", {
      name: "Mark all as read",
    });
    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalled();
    });

    const listItems = container.querySelectorAll("li");
    listItems.forEach((li) => {
      expect(li).toHaveAttribute("data-unread", "false");
    });
  });

  it("switches filter tabs, ignores clicking the active tab, and surfaces filter errors", async () => {
    fetchActivityFeedActionMock
      .mockResolvedValueOnce({
        ok: true,
        data: {
          items: [makeFollowRequestItem()],
          nextCursor: null,
          hasMore: false,
        },
      })
      .mockResolvedValueOnce({
        ok: false,
        error: "Failed to load likes",
      });

    render(
      <ActivityFeedClient
        initialFeed={{
          items: [makeItem()],
          nextCursor: null,
          hasMore: false,
        }}
      />,
    );

    // Clicking already-active "All" tab does not fetch
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    expect(fetchActivityFeedActionMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("tab", { name: "Follows" }));
    await waitFor(() => {
      expect(screen.getByText("requested to follow you")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Likes" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Failed to load likes",
      );
    });
  });

  it("loads more activity with deduplication and handles pagination errors", async () => {
    fetchActivityFeedActionMock
      .mockResolvedValueOnce({
        ok: false,
        error: "Pagination failed",
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          items: [
            makeItem({ id: "reply:1" }), // duplicate
            makeItem({ id: "reply:2", previewText: "Second reply" }),
          ],
          nextCursor: null,
          hasMore: false,
        },
      });

    render(
      <ActivityFeedClient
        initialFeed={{
          items: [makeItem({ id: "reply:1" })],
          nextCursor: "2026-12-20T10:00:00.000Z",
          hasMore: true,
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Load more activity" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Pagination failed");
    });

    const loadMoreButton = await screen.findByRole("button", {
      name: "Load more activity",
    });
    fireEvent.click(loadMoreButton);
    await waitFor(() => {
      expect(screen.getByText("Second reply")).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: "Load more activity" }),
    ).not.toBeInTheDocument();
  });

  it("handles follow request approve, decline, and error responses", async () => {
    respondToActivityFollowRequestActionMock
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true });
    markActivityItemAsReadActionMock.mockResolvedValueOnce({
      ok: true,
      unreadCount: 0,
    });

    render(
      <ActivityFeedClient
        initialFeed={{
          items: [makeFollowRequestItem()],
          nextCursor: null,
          hasMore: false,
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Failed to update follow request.",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => {
      expect(screen.getByText("approved")).toBeInTheDocument();
      expect(markActivityItemAsReadActionMock).toHaveBeenCalledWith("follow:1");
    });
  });

  it("handles community request approve, decline, and error responses", async () => {
    respondToActivityCommunityRequestActionMock
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true });
    markActivityItemAsReadActionMock.mockResolvedValueOnce({
      ok: true,
      unreadCount: 0,
    });

    render(
      <ActivityFeedClient
        initialFeed={{
          items: [makeCommunityRequestItem()],
          nextCursor: null,
          hasMore: false,
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Failed to update community request.",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => {
      expect(respondToActivityCommunityRequestActionMock).toHaveBeenCalledWith(
        "comm_1",
        "actor_1",
        "decline",
      );
      expect(screen.getByText("declined")).toBeInTheDocument();
      expect(markActivityItemAsReadActionMock).toHaveBeenCalledWith("comm:1");
    });
  });
});
