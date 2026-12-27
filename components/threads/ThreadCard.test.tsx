import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  refreshMock,
  toastErrorMock,
  toastSuccessMock,
  startDirectConversationActionMock,
  toggleFollowActionMock,
  handleLikeMock,
  handleRepostMock,
  handleBookmarkMock,
  handleDeleteMock,
  setErrorMessageMock,
  useThreadActionsMock,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  startDirectConversationActionMock: vi.fn(),
  toggleFollowActionMock: vi.fn(),
  handleLikeMock: vi.fn(),
  handleRepostMock: vi.fn(),
  handleBookmarkMock: vi.fn(),
  handleDeleteMock: vi.fn(),
  setErrorMessageMock: vi.fn(),
  useThreadActionsMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    refresh: refreshMock,
  }),
}));

vi.mock("next/image", () => ({
  default: ({ alt, ...props }: { alt: string; src: string }) => (
    <img alt={alt} {...props} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastErrorMock,
    success: toastSuccessMock,
  },
}));

vi.mock("@/lib/actions/message.actions", () => ({
  startDirectConversationAction: startDirectConversationActionMock,
}));

vi.mock("@/lib/actions/follow.actions", () => ({
  toggleFollowAction: toggleFollowActionMock,
}));

vi.mock("@/hooks/useThreadActions", () => ({
  useThreadActions: useThreadActionsMock,
}));

vi.mock("@/components/threads/ThreadText", () => ({
  default: ({ text }: { text: string }) => <span>{text}</span>,
}));

vi.mock("@/components/threads/QuotedThreadCard", () => ({
  default: () => <div data-testid="quoted-thread-card" />,
}));

vi.mock("@/components/threads/QuoteThreadDialog", () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <div data-testid="quote-thread-dialog" /> : null,
}));

vi.mock("@/components/threads/DeleteThreadDialog", () => ({
  default: ({
    open,
    onCancel,
    onConfirm,
  }: {
    open: boolean;
    onCancel: () => void;
    onConfirm: () => void;
  }) =>
    open ? (
      <div data-testid="delete-thread-dialog">
        <button type="button" onClick={onCancel}>
          Cancel delete
        </button>
        <button type="button" onClick={onConfirm}>
          Confirm delete
        </button>
      </div>
    ) : null,
}));

import ThreadCard from "@/components/threads/ThreadCard";

const baseProps = {
  id: "thread_1",
  publicId: "pub_1",
  isReply: false,
  text: "Hello from ThreadCard",
  media: [],
  mentions: [],
  createdAt: new Date("2026-12-26T12:00:00.000Z"),
  authorId: "user_author",
  currentUserId: "user_viewer",
  community: null,
  likeCount: 3,
  isLiked: false,
  repostCount: 1,
  quoteCount: 0,
  isReposted: false,
  isBookmarked: false,
  canRepostOrQuote: true,
  hideCounts: false,
  followStatus: "active" as const,
  replyCount: 0,
  latestReply: null,
  quotedThread: null,
  author: {
    name: "Alice",
    username: "alice",
    image: "",
  },
};

describe("components/threads/ThreadCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useThreadActionsMock.mockReturnValue({
      errorMessage: "",
      setErrorMessage: setErrorMessageMock,
      likeCount: 3,
      isLiked: false,
      repostCount: 1,
      isReposted: false,
      isBookmarked: false,
      isDeletePending: false,
      isLikePending: false,
      isRepostPending: false,
      isBookmarkPending: false,
      handleLike: handleLikeMock,
      handleRepost: handleRepostMock,
      handleBookmark: handleBookmarkMock,
      handleDelete: handleDeleteMock,
    });
  });

  it("renders author details, thread text, and profile links", () => {
    render(<ThreadCard {...baseProps} />);

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Hello from ThreadCard")).toBeInTheDocument();

    const profileLinks = screen.getAllByRole("link", { name: /alice/i });
    expect(profileLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of profileLinks) {
      expect(link).toHaveAttribute("href", "/@alice");
    }
  });

  it("navigates to DM thread when message action succeeds", async () => {
    startDirectConversationActionMock.mockResolvedValueOnce({
      success: true,
      conversationId: "conv_99",
    });

    render(<ThreadCard {...baseProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Message @alice" }));

    await waitFor(() => {
      expect(startDirectConversationActionMock).toHaveBeenCalledWith(
        "user_author",
      );
      expect(pushMock).toHaveBeenCalledWith("/conversations/conv_99");
    });
  });

  it("shows an error toast when starting a DM fails or throws", async () => {
    startDirectConversationActionMock
      .mockResolvedValueOnce({
        success: false,
        message: "Cannot message this user.",
      })
      .mockRejectedValueOnce(new Error("network"));

    render(<ThreadCard {...baseProps} />);

    const dmBtn = screen.getByRole("button", { name: "Message @alice" });
    fireEvent.click(dmBtn);
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Cannot message this user.");
    });

    fireEvent.click(dmBtn);
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Unable to open conversation.",
      );
    });
  });

  it("triggers bookmark and like handlers and reflects active states", () => {
    useThreadActionsMock.mockReturnValueOnce({
      errorMessage: "",
      setErrorMessage: setErrorMessageMock,
      likeCount: 4,
      isLiked: true,
      repostCount: 2,
      isReposted: true,
      isBookmarked: true,
      isDeletePending: false,
      isLikePending: false,
      isRepostPending: false,
      isBookmarkPending: false,
      handleLike: handleLikeMock,
      handleRepost: handleRepostMock,
      handleBookmark: handleBookmarkMock,
      handleDelete: handleDeleteMock,
    });

    render(<ThreadCard {...baseProps} isBookmarked />);

    const likeBtn = screen.getByRole("button", { name: "Unlike thread" });
    expect(likeBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(likeBtn);
    expect(handleLikeMock).toHaveBeenCalledTimes(1);

    const bookmarkBtn = screen.getByRole("button", { name: "Remove bookmark" });
    expect(bookmarkBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(bookmarkBtn);
    expect(handleBookmarkMock).toHaveBeenCalledTimes(1);
  });

  it("hides counts when hideCounts is true and opens repost/quote menu actions", async () => {
    render(<ThreadCard {...baseProps} hideCounts quoteCount={2} />);

    expect(screen.queryByText("3")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Repost or quote thread" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Repost" }));
    expect(handleRepostMock).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Repost or quote thread" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    expect(
      await screen.findByTestId("quote-thread-dialog"),
    ).toBeInTheDocument();
  });

  it("renders errorMessage alert when useThreadActions reports an error", () => {
    useThreadActionsMock.mockReturnValueOnce({
      errorMessage: "Something went wrong.",
      setErrorMessage: setErrorMessageMock,
      likeCount: 3,
      isLiked: false,
      repostCount: 1,
      isReposted: false,
      isBookmarked: false,
      isDeletePending: false,
      isLikePending: false,
      isRepostPending: false,
      isBookmarkPending: false,
      handleLike: handleLikeMock,
      handleRepost: handleRepostMock,
      handleBookmark: handleBookmarkMock,
      handleDelete: handleDeleteMock,
    });

    render(<ThreadCard {...baseProps} />);
    expect(screen.getByText("Something went wrong.")).toBeInTheDocument();
  });

  it("handles guest mode by disabling auth-only actions and hiding follow/DM controls", () => {
    render(<ThreadCard {...baseProps} currentUserId="" followStatus="none" />);

    expect(
      screen.queryByRole("button", { name: /Follow or view/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Message @alice" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign in to like this thread" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Sign in to bookmark this thread" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", {
        name: "Sign in to repost or quote this thread",
      }),
    ).toBeDisabled();
  });

  it("handles follow badge popover for pending and failed follow toggles", async () => {
    toggleFollowActionMock.mockResolvedValueOnce({
      success: true,
      status: "pending",
    });

    const { unmount } = render(
      <ThreadCard {...baseProps} followStatus="none" />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Follow or view Alice's profile" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Follow" }));

    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Follow request sent to @alice",
      );
    });
    expect(refreshMock).toHaveBeenCalled();
    unmount();

    // Failed toggle rolls back
    toggleFollowActionMock.mockResolvedValueOnce({
      success: false,
      message: "Blocked",
    });
    const second = render(
      <ThreadCard {...baseProps} id="thread_2" followStatus="none" />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Follow or view Alice's profile" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Follow" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Blocked");
    });
    second.unmount();

    // Thrown toggle rolls back with fallback toast
    toggleFollowActionMock.mockRejectedValueOnce(new Error("fail"));
    render(<ThreadCard {...baseProps} id="thread_3" followStatus="none" />);

    fireEvent.click(
      screen.getByRole("button", { name: "Follow or view Alice's profile" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Follow" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Unable to update follow status.",
      );
    });
  });

  it("opens and handles DeleteThreadDialog for owners and moderators", async () => {
    render(<ThreadCard {...baseProps} canDelete />);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(setErrorMessageMock).toHaveBeenCalledWith("");
    expect(
      await screen.findByTestId("delete-thread-dialog"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(handleDeleteMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Cancel delete" }));
    await waitFor(() => {
      expect(
        screen.queryByTestId("delete-thread-dialog"),
      ).not.toBeInTheDocument();
    });
  });

  it("renders media grids, private community tag, repostedBy, quotedThread, and latestReply variants", () => {
    const replyClickMock = vi.fn();

    const { rerender } = render(
      <ThreadCard
        {...baseProps}
        media={[
          { url: "https://example.com/1.png", key: "k1" },
          { url: "https://example.com/2.png", key: "k2" },
        ]}
        community={{
          publicId: "comm_1",
          name: "React Devs",
          visibility: "private",
        }}
        repostedBy={{
          name: "Bob",
          username: "bob",
          repostedAt: "2026-12-26T12:05:00.000Z",
        }}
        quotedThread={{
          id: "q1",
          publicId: "qp1",
          text: "Quoted",
          media: [],
          createdAt: "2026-12-26T11:00:00.000Z",
          isUnavailable: false,
          author: { name: "Carol", username: "carol", image: "" },
        }}
        replyCount={3}
        latestReply={{
          id: "r1",
          text: "",
          hasMedia: true,
          author: { name: "Dave", username: "dave", image: "" },
        }}
      />,
    );

    expect(screen.getByText("Bob reposted")).toBeInTheDocument();
    expect(screen.getByText("React Devs")).toBeInTheDocument();
    expect(screen.getByLabelText("Private community")).toBeInTheDocument();
    expect(screen.getByTestId("quoted-thread-card")).toBeInTheDocument();
    expect(screen.getByText("Shared an image")).toBeInTheDocument();
    expect(screen.getByText("View all 3 replies")).toBeInTheDocument();

    rerender(
      <ThreadCard
        {...baseProps}
        isReply
        onReplyClick={replyClickMock}
        media={[{ url: "https://example.com/only.png", key: "" }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reply to @alice" }));
    expect(replyClickMock).toHaveBeenCalledTimes(1);

    rerender(
      <ThreadCard
        {...baseProps}
        isReply={false}
        canRepostOrQuote={false}
        isReposted={false}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Private threads cannot be reposted or quoted",
      }),
    ).toBeDisabled();
  });
});
