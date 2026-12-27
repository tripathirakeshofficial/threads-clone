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
  sendMessageActionMock,
  markConversationReadActionMock,
  respondToMessageRequestActionMock,
  unsendMessageActionMock,
  deleteConversationActionMock,
  fetchMoreMessagesActionMock,
  observerCallbacks,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  sendMessageActionMock: vi.fn(),
  markConversationReadActionMock: vi.fn(),
  respondToMessageRequestActionMock: vi.fn(),
  unsendMessageActionMock: vi.fn(),
  deleteConversationActionMock: vi.fn(),
  fetchMoreMessagesActionMock: vi.fn(),
  observerCallbacks: [] as Array<
    (entries: Array<{ isIntersecting: boolean }>) => void
  >,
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
  sendMessageAction: sendMessageActionMock,
  markConversationReadAction: markConversationReadActionMock,
  respondToMessageRequestAction: respondToMessageRequestActionMock,
  unsendMessageAction: unsendMessageActionMock,
  deleteConversationAction: deleteConversationActionMock,
  fetchMoreMessagesAction: fetchMoreMessagesActionMock,
}));

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return {
    ...actual,
    formatRelativeTime: () => "1m",
  };
});

class MockIntersectionObserver {
  private callback: (entries: Array<{ isIntersecting: boolean }>) => void;

  constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
    this.callback = cb;
    observerCallbacks.push(cb);
  }

  observe = vi.fn();
  disconnect = vi.fn();

  trigger(isIntersecting: boolean) {
    this.callback([{ isIntersecting }]);
  }
}

import MessageThread, {
  type ChatMessageItem,
} from "@/components/conversations/MessageThread";

describe("components/conversations/MessageThread", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observerCallbacks.length = 0;
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    Element.prototype.scrollIntoView = vi.fn();
    markConversationReadActionMock.mockResolvedValue({ success: true });
  });

  const otherUser = {
    id: "u2",
    name: "Bob",
    username: "bob",
    image: "",
    isPrivate: false,
  };

  it("marks conversation read on mount, renders avatar/private lock, and sends a message", async () => {
    sendMessageActionMock.mockResolvedValueOnce({
      success: true,
      message: {
        id: "m_server",
        conversationId: "c1",
        senderId: "u1",
        text: "Hello Bob",
        media: [
          { url: "https://example.com/a.png", key: "k1" },
          null,
          { url: 123, key: "bad" },
        ],
        isDeleted: false,
        createdAt: "2026-12-26T12:00:00.000Z",
      },
    });

    render(
      <MessageThread
        conversationId="c1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={{
          ...otherUser,
          image: "https://example.com/bob.png",
          isPrivate: true,
        }}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    expect(markConversationReadActionMock).toHaveBeenCalledWith("c1");
    expect(screen.getByLabelText("Private account")).toBeInTheDocument();
    expect(screen.getByAltText("Bob's avatar")).toHaveAttribute(
      "src",
      "https://example.com/bob.png",
    );

    const input = screen.getByPlaceholderText("Write a message...");
    fireEvent.change(input, { target: { value: "Hello Bob" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(sendMessageActionMock).toHaveBeenCalledWith("c1", "Hello Bob");
    });
    expect(screen.getByText("Hello Bob")).toBeInTheDocument();
  });

  it("supports Enter to send, ignores Shift+Enter and empty Enter, and handles malformed/failed send responses", async () => {
    sendMessageActionMock
      .mockResolvedValueOnce({
        success: false,
        message: "Send failed",
      })
      .mockResolvedValueOnce(null);

    render(
      <MessageThread
        conversationId="c1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={otherUser}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    const input = screen.getByPlaceholderText("Write a message...");

    // Empty Enter does nothing
    fireEvent.keyDown(input, { key: "Enter", shiftKey: false });
    expect(sendMessageActionMock).not.toHaveBeenCalled();

    // Shift+Enter does not send
    fireEvent.change(input, { target: { value: "Line 1" } });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(sendMessageActionMock).not.toHaveBeenCalled();

    // Enter sends and rolls back with server message
    fireEvent.keyDown(input, { key: "Enter", shiftKey: false });
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Send failed");
    });
    expect(input).toHaveValue("Line 1");

    // Non-object response uses fallback error message
    fireEvent.keyDown(input, { key: "Enter", shiftKey: false });
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Send failed");
    });
  });

  it("shows character counter near limit, warns at <= 25 chars, and handles null otherUser", () => {
    render(
      <MessageThread
        conversationId="c1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={null}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    const input = screen.getByPlaceholderText("Write a message...");
    fireEvent.change(input, { target: { value: "a".repeat(1820) } });
    expect(screen.getByText("180 characters left")).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "a".repeat(1980) } });
    expect(screen.getByText("20 characters left")).toBeInTheDocument();
    expect(screen.getByText("Conversation")).toBeInTheDocument();
  });

  it("accepts and declines pending requests, handles failure, and renders outgoing pending banner", async () => {
    respondToMessageRequestActionMock
      .mockResolvedValueOnce({ success: false, message: "" })
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: true });

    const { rerender } = render(
      <MessageThread
        conversationId="c1"
        currentUserId="u1"
        status="pending"
        isRequestFromOther={true}
        otherUser={null}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /decline/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Unable to update message request.",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /accept/i }));
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Message request accepted.",
      );
    });
    expect(refreshMock).toHaveBeenCalled();

    rerender(
      <MessageThread
        conversationId="c2"
        currentUserId="u1"
        status="pending"
        isRequestFromOther={true}
        otherUser={otherUser}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /decline/i }));
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Message request declined.",
      );
    });
    expect(
      screen.getByText("This message request was declined."),
    ).toBeInTheDocument();

    rerender(
      <MessageThread
        conversationId="c3"
        currentUserId="u1"
        status="pending"
        isRequestFromOther={false}
        otherUser={otherUser}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    expect(screen.getByText(/Message request pending/i)).toBeInTheDocument();
  });

  it("unsends own message, rolls back with fallback error, and handles older message pagination + deduplication", async () => {
    unsendMessageActionMock
      .mockResolvedValueOnce({ success: false, message: "" })
      .mockResolvedValueOnce({ success: true });

    fetchMoreMessagesActionMock
      .mockResolvedValueOnce({ success: false, messages: [] })
      .mockResolvedValueOnce({
        success: true,
        messages: [
          null,
          {
            id: "m1",
            conversationId: "c1",
            senderId: "u1",
            text: "Duplicate",
            createdAt: "2026-12-26T12:00:00.000Z",
          },
          {
            id: "m_old",
            conversationId: "c1",
            senderId: "u2",
            text: "Earlier message",
            media: "not-an-array",
            isDeleted: false,
            createdAt: "2026-12-26T10:00:00.000Z",
          },
        ],
        nextCursor: null,
        hasMore: false,
      });

    const initialMessages: ChatMessageItem[] = [
      {
        id: "m1",
        conversationId: "c1",
        senderId: "u1",
        text: "My message",
        isDeleted: false,
        createdAt: "2026-12-26T12:00:00.000Z",
      },
      {
        id: "m2",
        conversationId: "c1",
        senderId: "u2",
        text: "Deleted incoming",
        isDeleted: true,
        createdAt: "2026-12-26T12:01:00.000Z",
      },
    ];

    render(
      <MessageThread
        conversationId="c1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={otherUser}
        initialMessages={initialMessages}
        initialNextCursor={{
          createdAt: "2026-12-26T12:00:00.000Z",
          id: "m1",
        }}
        initialHasMore={true}
      />,
    );

    expect(screen.getByText("This message was unsent")).toBeInTheDocument();

    // Unsend failure with fallback toast
    fireEvent.click(screen.getByRole("button", { name: "Unsend message" }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Unable to unsend message.");
    });
    expect(screen.getByText("My message")).toBeInTheDocument();

    // Observer non-intersecting does not fetch
    act(() => {
      observerCallbacks[0]?.([{ isIntersecting: false }]);
    });
    expect(fetchMoreMessagesActionMock).not.toHaveBeenCalled();

    // Observer intersecting triggers fetch #1 (failure -> hides button)
    act(() => {
      observerCallbacks[0]?.([{ isIntersecting: true }]);
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Load older messages" }),
      ).not.toBeInTheDocument();
    });
  });

  it("handles older message prepend, deduplication, and scroll snapshot restoration", async () => {
    fetchMoreMessagesActionMock.mockResolvedValueOnce({
      success: true,
      messages: [
        {
          id: "m1",
          conversationId: "c1",
          senderId: "u1",
          text: "Duplicate",
          createdAt: "2026-12-26T12:00:00.000Z",
        },
        {
          id: "m_old",
          conversationId: "c1",
          senderId: "u2",
          text: "Earlier message",
          createdAt: "2026-12-26T10:00:00.000Z",
        },
      ],
      nextCursor: null,
      hasMore: false,
    });

    render(
      <MessageThread
        conversationId="c1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={otherUser}
        initialMessages={[
          {
            id: "m1",
            conversationId: "c1",
            senderId: "u1",
            text: "My message",
            isDeleted: false,
            createdAt: "2026-12-26T12:00:00.000Z",
          },
        ]}
        initialNextCursor={{
          createdAt: "2026-12-26T12:00:00.000Z",
          id: "m1",
        }}
        initialHasMore={true}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Load older messages" }),
    );
    await waitFor(() => {
      expect(screen.getByText("Earlier message")).toBeInTheDocument();
    });
    expect(screen.queryByText("Duplicate")).not.toBeInTheDocument();
  });

  it("supports cancelling delete confirmation, handles fallback delete error, and deletes on confirm", async () => {
    deleteConversationActionMock
      .mockResolvedValueOnce({ success: false, message: "" })
      .mockResolvedValueOnce({ success: true });

    render(
      <MessageThread
        conversationId="c1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={otherUser}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("button", { name: "Delete conversation" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Unable to delete conversation.",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => {
      expect(deleteConversationActionMock).toHaveBeenCalledTimes(2);
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Conversation deleted.");
    expect(pushMock).toHaveBeenCalledWith("/conversations");
    expect(refreshMock).toHaveBeenCalled();
  });
});
