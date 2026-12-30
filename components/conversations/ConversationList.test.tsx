import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  refreshMock,
  toastErrorMock,
  toastSuccessMock,
  deleteConversationActionMock,
  fetchMoreConversationsActionMock,
  startDirectConversationActionMock,
  fetchRealtimeSyncMock,
  useLiveSyncMock,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  deleteConversationActionMock: vi.fn(),
  fetchMoreConversationsActionMock: vi.fn(),
  startDirectConversationActionMock: vi.fn(),
  fetchRealtimeSyncMock: vi.fn(),
  useLiveSyncMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { fill: _fill, ...rest } = props;
    return <img {...rest} alt={String(props.alt ?? "")} />;
  },
}));

vi.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => toastErrorMock(...args),
    success: (...args: unknown[]) => toastSuccessMock(...args),
  },
}));

vi.mock("@/lib/actions/message.actions", () => ({
  deleteConversationAction: (...args: unknown[]) =>
    deleteConversationActionMock(...args),
  fetchMoreConversationsAction: (...args: unknown[]) =>
    fetchMoreConversationsActionMock(...args),
  startDirectConversationAction: (...args: unknown[]) =>
    startDirectConversationActionMock(...args),
}));

vi.mock("@/lib/realtime/syncClient", () => ({
  fetchRealtimeSync: (...args: unknown[]) => fetchRealtimeSyncMock(...args),
}));

vi.mock("@/hooks/useLiveSync", () => ({
  useLiveSync: (opts: unknown) => useLiveSyncMock(opts),
}));

import ConversationList, {
  type ConversationSummary,
} from "@/components/conversations/ConversationList";

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: ObserverCallback;
  observed: Element[] = [];
  disconnected = false;

  constructor(callback: ObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }

  observe(el: Element) {
    this.observed.push(el);
  }

  disconnect() {
    this.disconnected = true;
  }

  trigger(isIntersecting: boolean) {
    this.callback([{ isIntersecting }]);
  }
}

const makeConv = (
  overrides: Partial<ConversationSummary> & { id: string },
): ConversationSummary => ({
  isGroup: false,
  groupTitle: null,
  memberCount: 2,
  status: "active",
  initiatedBy: "u1",
  isRequestFromOther: false,
  lastMessageAt: "2026-12-30T00:00:00.000Z",
  lastMessagePreview: "Hello",
  lastMessageSenderId: "u2",
  unreadCount: 0,
  otherUser: {
    id: `user-${overrides.id}`,
    name: `User ${overrides.id}`,
    username: `user_${overrides.id}`,
    image: "/assets/profile.svg",
    isPrivate: false,
  },
  ...overrides,
});

describe("components/conversations/ConversationList", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    MockIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    vi.stubGlobal("fetch", fetchMock);
    useLiveSyncMock.mockImplementation(() => ({
      snapshot: null,
      isSyncing: false,
      error: null,
      refresh: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens following dropdown, handles fetch error & empty state, and closes on outside click", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500 });

    render(
      <ConversationList inboxConversations={[]} requestConversations={[]} />,
    );

    const toggleBtn = screen.getByRole("button", {
      name: "Message people you follow",
    });

    await act(async () => {
      fireEvent.click(toggleBtn);
    });

    expect(toastErrorMock).toHaveBeenCalledWith(
      "Unable to load following accounts.",
    );

    await act(async () => {
      fireEvent.click(toggleBtn);
    });
    expect(
      screen.queryByText("Not following anyone yet."),
    ).not.toBeInTheDocument();

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValueOnce({ users: [] }),
    });
    await act(async () => {
      fireEvent.click(toggleBtn);
    });
    expect(screen.getByText("Not following anyone yet.")).toBeInTheDocument();

    await act(async () => {
      fireEvent.mouseDown(document.body);
    });
    expect(
      screen.queryByText("Not following anyone yet."),
    ).not.toBeInTheDocument();
  });

  it("picks existing user directly or starts a new conversation with custom and default handlers", async () => {
    const inbox = [
      makeConv({
        id: "c1",
        otherUser: {
          id: "u_existing",
          name: "Alice",
          username: "alice",
          image: "",
          isPrivate: false,
        },
      }),
    ];

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValueOnce({
        users: [
          {
            id: "u_existing",
            name: "Alice",
            username: "alice",
            image: "",
            isPrivate: false,
          },
          {
            id: "u_new",
            name: "Bob",
            username: "bob",
            image: "https://example.com/bob.png",
            isPrivate: true,
          },
        ],
      }),
    });

    const onStartConversation = vi
      .fn()
      .mockResolvedValueOnce({ success: false, message: "Cannot DM" })
      .mockResolvedValueOnce({ success: true, conversationId: "c_bob" });

    const { rerender } = render(
      <ConversationList
        inboxConversations={inbox}
        requestConversations={[]}
        onStartConversation={onStartConversation}
      />,
    );

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Message people you follow" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Alice/i }));
    expect(pushMock).toHaveBeenCalledWith("/conversations/c1");
    expect(onStartConversation).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValueOnce({
        users: [
          {
            id: "u_new",
            name: "Bob",
            username: "bob",
            image: "",
            isPrivate: true,
          },
        ],
      }),
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Message people you follow" }),
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Bob/i }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Cannot DM");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Bob/i }));
    });
    expect(pushMock).toHaveBeenCalledWith("/conversations/c_bob");
    expect(refreshMock).toHaveBeenCalled();

    // Default startDirectConversationAction fallback when onStartConversation is omitted
    startDirectConversationActionMock.mockResolvedValueOnce({
      success: true,
      conversationId: "c_default",
    });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValueOnce({
        users: [
          {
            id: "u_charlie",
            name: "Charlie",
            username: "charlie",
            image: "",
            isPrivate: false,
          },
        ],
      }),
    });
    rerender(
      <ConversationList inboxConversations={inbox} requestConversations={[]} />,
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Message people you follow" }),
      );
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Charlie/i }));
    });
    expect(startDirectConversationActionMock).toHaveBeenCalledWith("u_charlie");
    expect(pushMock).toHaveBeenCalledWith("/conversations/c_default");
  });

  it("handles delete confirmation, cancel, rollback on failure, and redirect when deleting active chat", async () => {
    const inbox = [makeConv({ id: "c1" }), makeConv({ id: "c2" })];
    deleteConversationActionMock
      .mockResolvedValueOnce({ success: false, message: "Delete failed" })
      .mockResolvedValueOnce({ success: true });

    render(
      <ConversationList
        inboxConversations={inbox}
        requestConversations={[]}
        activeConversationId="c1"
      />,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: "Delete conversation" })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("button", { name: "Delete" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Delete conversation" })[0],
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Delete failed");
    expect(screen.getByText("User c1")).toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Delete conversation" })[0],
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Conversation deleted.");
    expect(pushMock).toHaveBeenCalledWith("/conversations");
    expect(refreshMock).toHaveBeenCalled();
  });

  it("paginates both inbox and requests via IntersectionObserver, deduplicates, and stops on error", async () => {
    const cursor1 = { lastMessageAt: "2026-12-30T00:00:00.000Z", id: "c1" };
    const cursor2 = { lastMessageAt: "2026-12-29T00:00:00.000Z", id: "c2" };

    fetchMoreConversationsActionMock
      .mockResolvedValueOnce({
        success: true,
        conversations: [makeConv({ id: "c1" }), makeConv({ id: "c2" })],
        nextCursor: cursor2,
        hasMore: true,
      })
      .mockResolvedValueOnce({
        success: false,
        conversations: [],
        nextCursor: null,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        success: true,
        conversations: [
          makeConv({ id: "r1", status: "pending" }),
          makeConv({ id: "r2", status: "pending" }),
        ],
        nextCursor: cursor2,
        hasMore: true,
      })
      .mockResolvedValueOnce({
        success: false,
        conversations: [],
        nextCursor: null,
        hasMore: false,
      });

    render(
      <ConversationList
        inboxConversations={[makeConv({ id: "c1" })]}
        requestConversations={[makeConv({ id: "r1", status: "pending" })]}
        initialInboxCursor={cursor1}
        initialInboxHasMore={true}
        initialRequestsCursor={cursor1}
        initialRequestsHasMore={true}
      />,
    );

    await act(async () => {
      MockIntersectionObserver.instances.at(-1)?.trigger(true);
    });
    await waitFor(() => {
      expect(screen.getByText("User c2")).toBeInTheDocument();
    });

    await act(async () => {
      MockIntersectionObserver.instances.at(-1)?.trigger(true);
    });
    await waitFor(() => {
      expect(screen.queryByText("Scroll for more")).not.toBeInTheDocument();
    });

    // Switch to requests tab and paginate requests too
    fireEvent.click(screen.getByRole("button", { name: /Requests/i }));
    expect(screen.getByText("User r1")).toBeInTheDocument();

    await act(async () => {
      MockIntersectionObserver.instances.at(-1)?.trigger(true);
    });
    await waitFor(() => {
      expect(screen.getByText("User r2")).toBeInTheDocument();
    });

    await act(async () => {
      MockIntersectionObserver.instances.at(-1)?.trigger(true);
    });
    await waitFor(() => {
      expect(screen.queryByText("Scroll for more")).not.toBeInTheDocument();
    });

    // Switch back to Inbox tab
    fireEvent.click(screen.getByRole("button", { name: "Inbox" }));
    expect(screen.getByText("User c1")).toBeInTheDocument();
  });

  it("filters conversations by search query, initializes on requests tab, and renders badges/fallbacks", () => {
    const inbox = [
      makeConv({
        id: "c_private",
        status: "pending",
        isRequestFromOther: false,
        lastMessagePreview: "",
        unreadCount: 150,
        otherUser: {
          id: "u_priv",
          name: "Zoe",
          username: "zoe_dev",
          image: "",
          isPrivate: true,
        },
      }),
      makeConv({
        id: "c_unknown",
        lastMessageAt: null,
        lastMessagePreview: "Secret note",
        unreadCount: 3,
        otherUser: null,
      }),
    ];
    const requests = [makeConv({ id: "r_active", status: "pending" })];

    render(
      <ConversationList
        inboxConversations={inbox}
        requestConversations={requests}
        activeConversationId="r_active"
      />,
    );

    // Starts on Requests tab because activeConversationId is in requestConversations
    expect(screen.getByText("User r_active")).toBeInTheDocument();

    // Switch to Inbox tab
    fireEvent.click(screen.getByRole("button", { name: "Inbox" }));
    expect(screen.getByLabelText("Private account")).toBeInTheDocument();
    expect(screen.getByText("Request sent · Pending")).toBeInTheDocument();
    expect(screen.getByText("99+")).toBeInTheDocument();
    expect(screen.getByText("Unknown User")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();

    // Filter by search query
    const search = screen.getByPlaceholderText("Search conversations...");
    fireEvent.change(search, { target: { value: "secret" } });
    expect(screen.getByText("Unknown User")).toBeInTheDocument();
    expect(screen.queryByText("Zoe")).not.toBeInTheDocument();

    // Empty state on Requests tab when filtered out
    fireEvent.click(screen.getByRole("button", { name: /Requests/i }));
    expect(
      screen.getByText("No pending message requests."),
    ).toBeInTheDocument();
  });

  it("renders group chats with fallback title and refreshes on live sync cursor change", () => {
    const inbox = [
      makeConv({
        id: "g1",
        isGroup: true,
        groupTitle: "   ",
        memberCount: 4,
        lastMessagePreview: "",
        otherUser: null,
      }),
    ];

    render(
      <ConversationList
        inboxConversations={inbox}
        requestConversations={[]}
        activeConversationId="g1"
      />,
    );

    expect(screen.getByText("Group chat")).toBeInTheDocument();
    expect(
      screen.getByText(/4 members · No messages yet/i),
    ).toBeInTheDocument();

    const liveOpts = useLiveSyncMock.mock.calls.at(-1)?.[0] as {
      fetcher: (signal: AbortSignal) => Promise<unknown>;
      onSnapshot: (snapshot: { cursor?: string }) => void;
    };

    const controller = new AbortController();
    void liveOpts.fetcher(controller.signal);
    expect(fetchRealtimeSyncMock).toHaveBeenCalledWith(controller.signal, "g1");

    act(() => {
      liveOpts.onSnapshot({ cursor: "cursor_1" });
    });
    expect(refreshMock).not.toHaveBeenCalled();

    act(() => {
      liveOpts.onSnapshot({ cursor: "cursor_2" });
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
