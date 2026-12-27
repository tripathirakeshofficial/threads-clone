import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  refreshMock,
  toastSuccessMock,
  toastErrorMock,
  deleteConversationActionMock,
  fetchMoreConversationsActionMock,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  deleteConversationActionMock: vi.fn(),
  fetchMoreConversationsActionMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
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
  toast: { success: toastSuccessMock, error: toastErrorMock },
}));

vi.mock("@/lib/actions/message.actions", () => ({
  deleteConversationAction: deleteConversationActionMock,
  fetchMoreConversationsAction: fetchMoreConversationsActionMock,
}));

vi.mock("@/lib/utils", () => ({
  formatRelativeTime: () => "2m",
}));

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;
let observerCallback: ObserverCallback | null = null;

class MockIntersectionObserver {
  constructor(cb: ObserverCallback) {
    observerCallback = cb;
  }
  observe = vi.fn();
  disconnect = vi.fn();
}

import ConversationList, {
  type ConversationSummary,
} from "@/components/conversations/ConversationList";

const makeConv = (
  id: string,
  name: string,
  overrides: Partial<ConversationSummary> = {},
): ConversationSummary => ({
  id,
  status: "active",
  initiatedBy: "u1",
  isRequestFromOther: false,
  lastMessageAt: "2026-12-26T12:00:00.000Z",
  lastMessagePreview: "Hello there",
  lastMessageSenderId: "u2",
  unreadCount: 0,
  otherUser: {
    id: `u_${id}`,
    name,
    username: name.toLowerCase(),
    image: "",
    isPrivate: false,
  },
  ...overrides,
});

describe("components/conversations/ConversationList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observerCallback = null;
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  });

  it("switches between Inbox and Requests tabs, defaults to Requests when activeConversationId is in requests, and filters by search", () => {
    const inbox = [makeConv("c1", "Alice", { unreadCount: 3 })];
    const requests = [
      makeConv("c2", "Bob", {
        status: "pending",
        isRequestFromOther: true,
        otherUser: {
          id: "u_c2",
          name: "Bob",
          username: "bob",
          image: "",
          isPrivate: true,
        },
      }),
    ];

    render(
      <ConversationList
        inboxConversations={inbox}
        requestConversations={requests}
        activeConversationId="c2"
      />,
    );

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByLabelText("Private account")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /inbox/i }));
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();

    const search = screen.getByPlaceholderText("Search conversations...");
    fireEvent.change(search, { target: { value: "nonexistent" } });
    expect(screen.getByText(/No conversations yet\./i)).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /requests/i }));
    fireEvent.change(search, { target: { value: "missing" } });
    expect(
      screen.getByText("No pending message requests."),
    ).toBeInTheDocument();
  });

  it("supports cancelling delete confirmation and deleting active conversation with redirect", async () => {
    deleteConversationActionMock.mockResolvedValueOnce({ success: true });

    render(
      <ConversationList
        inboxConversations={[makeConv("c1", "Alice")]}
        requestConversations={[]}
        activeConversationId="c1"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("button", { name: "Delete" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(deleteConversationActionMock).toHaveBeenCalledWith("c1");
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Conversation deleted.");
    expect(pushMock).toHaveBeenCalledWith("/conversations");
    expect(refreshMock).toHaveBeenCalled();
  });

  it("reverts optimistic delete and shows fallback error toast on failure", async () => {
    deleteConversationActionMock.mockResolvedValueOnce({
      success: false,
      message: "",
    });

    render(
      <ConversationList
        inboxConversations={[makeConv("c1", "Alice")]}
        requestConversations={[]}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Unable to delete conversation.",
      );
    });
    expect(screen.getByText("Alice")).toBeInTheDocument();
  });

  it("paginates inbox and requests conversations, deduplicates items, and stops on failure", async () => {
    const cursor = { lastMessageAt: "2026-12-26T12:00:00.000Z", id: "c1" };
    fetchMoreConversationsActionMock
      .mockResolvedValueOnce({
        success: true,
        conversations: [makeConv("c1", "Alice"), makeConv("c2", "Bob")],
        nextCursor: null,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        success: false,
        conversations: [],
        nextCursor: null,
        hasMore: false,
      });

    const { rerender } = render(
      <ConversationList
        inboxConversations={[makeConv("c1", "Alice")]}
        requestConversations={[]}
        initialInboxCursor={cursor}
        initialInboxHasMore={true}
      />,
    );

    await act(async () => {
      observerCallback?.([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(screen.getByText("Bob")).toBeInTheDocument();
    });
    expect(fetchMoreConversationsActionMock).toHaveBeenCalledWith(
      "inbox",
      cursor,
      20,
    );

    // Failed pagination on requests tab
    fetchMoreConversationsActionMock.mockResolvedValueOnce({
      success: false,
      conversations: [],
      nextCursor: null,
      hasMore: false,
    });

    rerender(
      <ConversationList
        inboxConversations={[makeConv("c1", "Alice")]}
        requestConversations={[makeConv("r1", "Cara")]}
        initialRequestsCursor={cursor}
        initialRequestsHasMore={true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /requests/i }));

    await act(async () => {
      observerCallback?.([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(fetchMoreConversationsActionMock).toHaveBeenCalledWith(
        "requests",
        cursor,
        20,
      );
    });
  });

  it("renders 99+ badges, outgoing pending request preview, empty preview, and unknown user fallback", () => {
    const manyRequests = Array.from({ length: 100 }, (_, i) =>
      makeConv(`r_${i}`, `Req${i}`, {
        status: "pending",
        isRequestFromOther: false,
        lastMessagePreview: i === 0 ? "" : "Hey",
      }),
    );

    render(
      <ConversationList
        inboxConversations={[
          makeConv("c_anon", "Anon", {
            otherUser: null,
            unreadCount: 150,
            lastMessageAt: null,
            lastMessagePreview: "",
          }),
        ]}
        requestConversations={manyRequests}
      />,
    );

    // Inbox renders Unknown User, empty preview, and unread 99+ badge (plus Requests tab 99+)
    expect(screen.getByText("Unknown User")).toBeInTheDocument();
    expect(screen.getByText("No messages yet")).toBeInTheDocument();
    expect(screen.getAllByText("99+")).toHaveLength(2);

    // Requests tab renders outgoing pending request previews
    fireEvent.click(screen.getByRole("button", { name: /requests/i }));
    expect(screen.getByText("Request sent · Pending")).toBeInTheDocument();
    expect(screen.getAllByText("Request sent · Hey")).toHaveLength(99);
  });
});
