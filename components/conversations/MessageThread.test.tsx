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
  toastInfoMock,
  deleteConversationActionMock,
  fetchMoreMessagesActionMock,
  markConversationReadActionMock,
  respondToMessageRequestActionMock,
  sendMessageActionMock,
  unsendMessageActionMock,
  updateGroupTitleActionMock,
  fetchRealtimeSyncMock,
  useLiveSyncMock,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastInfoMock: vi.fn(),
  deleteConversationActionMock: vi.fn(),
  fetchMoreMessagesActionMock: vi.fn(),
  markConversationReadActionMock: vi.fn(),
  respondToMessageRequestActionMock: vi.fn(),
  sendMessageActionMock: vi.fn(),
  unsendMessageActionMock: vi.fn(),
  updateGroupTitleActionMock: vi.fn(),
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
    info: (...args: unknown[]) => toastInfoMock(...args),
  },
}));

vi.mock("@/lib/actions/message.actions", () => ({
  deleteConversationAction: (...args: unknown[]) =>
    deleteConversationActionMock(...args),
  fetchMoreMessagesAction: (...args: unknown[]) =>
    fetchMoreMessagesActionMock(...args),
  markConversationReadAction: (...args: unknown[]) =>
    markConversationReadActionMock(...args),
  respondToMessageRequestAction: (...args: unknown[]) =>
    respondToMessageRequestActionMock(...args),
  sendMessageAction: (...args: unknown[]) => sendMessageActionMock(...args),
  unsendMessageAction: (...args: unknown[]) => unsendMessageActionMock(...args),
  updateGroupTitleAction: (...args: unknown[]) =>
    updateGroupTitleActionMock(...args),
}));

vi.mock("@/lib/realtime/syncClient", () => ({
  fetchRealtimeSync: (...args: unknown[]) => fetchRealtimeSyncMock(...args),
}));

vi.mock("@/hooks/useLiveSync", () => ({
  useLiveSync: (opts: unknown) => useLiveSyncMock(opts),
}));

import MessageThread, {
  type ChatMessageItem,
  type GroupParticipantSummary,
} from "@/components/conversations/MessageThread";

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: ObserverCallback;

  constructor(callback: ObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }

  observe() {}
  disconnect() {}

  trigger(isIntersecting: boolean) {
    this.callback([{ isIntersecting }]);
  }
}

const otherUser: GroupParticipantSummary = {
  id: "u2",
  name: "Alice",
  username: "alice",
  image: "/assets/profile.svg",
  isPrivate: true,
};

const makeMessage = (
  overrides: Partial<ChatMessageItem> & { id: string },
): ChatMessageItem => ({
  conversationId: "conv1",
  senderId: "u1",
  text: "Hello",
  media: [],
  isDeleted: false,
  createdAt: "2026-12-30T00:00:00.000Z",
  pending: false,
  deliveredTo: [],
  readBy: [],
  deletedFor: [],
  ...overrides,
});

describe("components/conversations/MessageThread", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    deleteConversationActionMock.mockReset();
    sendMessageActionMock.mockReset();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ users: [] }),
    });
    MockIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    vi.stubGlobal("fetch", fetchMock);
    Element.prototype.scrollIntoView = vi.fn();
    markConversationReadActionMock.mockResolvedValue({ success: true });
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

  it("marks conversation read on mount, sends via Enter/submit, shows char count, and rolls back on failure", async () => {
    sendMessageActionMock
      .mockResolvedValueOnce({
        success: true,
        message: makeMessage({ id: "m_confirmed", text: "Hi Alice" }),
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Send failed",
      })
      .mockResolvedValueOnce(null);

    render(
      <MessageThread
        conversationId="conv1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={otherUser}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    expect(markConversationReadActionMock).toHaveBeenCalledWith("conv1");
    expect(
      screen.getByText("Start the conversation below."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Private account")).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText("Write a message...");

    // Show character counter near limit (warning & non-warning colors)
    fireEvent.change(textarea, { target: { value: "a".repeat(1850) } });
    expect(screen.getByText("150 characters left")).toBeInTheDocument();
    fireEvent.change(textarea, { target: { value: "a".repeat(1980) } });
    expect(screen.getByText("20 characters left")).toBeInTheDocument();

    // Shift+Enter does not submit
    fireEvent.change(textarea, { target: { value: "Hi Alice" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    expect(sendMessageActionMock).not.toHaveBeenCalled();

    // Enter submits
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    await waitFor(() => {
      expect(sendMessageActionMock).toHaveBeenCalledWith("conv1", "Hi Alice");
      expect(screen.getByText("Hi Alice")).toBeInTheDocument();
    });

    // Failed send rolls back and restores draft
    fireEvent.change(textarea, { target: { value: "Retry me" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Send failed");
    });
    expect(textarea).toHaveValue("Retry me");

    // Wait for transition to finish before submitting again
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });

    // Non-object response uses fallback error message
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Failed to send message.");
    });
  });

  it("handles incoming/outgoing message requests and declined state", async () => {
    respondToMessageRequestActionMock
      .mockResolvedValueOnce({ success: false, message: "Request error" })
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: true });

    const { rerender } = render(
      <MessageThread
        conversationId="conv1"
        currentUserId="u1"
        status="pending"
        isRequestFromOther={true}
        otherUser={otherUser}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Accept/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Request error");
    });

    fireEvent.click(screen.getByRole("button", { name: /Accept/i }));
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Message request accepted.",
      );
      expect(refreshMock).toHaveBeenCalled();
    });

    rerender(
      <MessageThread
        conversationId="conv2"
        currentUserId="u1"
        status="pending"
        isRequestFromOther={true}
        otherUser={otherUser}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Decline/i }));
    await waitFor(() => {
      expect(
        screen.getByText("This message request was declined."),
      ).toBeInTheDocument();
    });

    rerender(
      <MessageThread
        conversationId="conv3"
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

  it("edits group title, toggles members popover, and handles group invite approval/decline", async () => {
    updateGroupTitleActionMock
      .mockResolvedValueOnce({ success: false, message: "Title error" })
      .mockResolvedValueOnce({ success: true, title: "Design Team" });

    const onRespondToGroupInvite = vi
      .fn()
      .mockResolvedValueOnce({ success: false, message: "Invite failed" })
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: true });

    const participants: GroupParticipantSummary[] = [
      { id: "u1", name: "Me", username: "me", image: "", isPrivate: false },
      otherUser,
    ];
    const pendingParticipants: GroupParticipantSummary[] = [
      { id: "u3", name: "Cara", username: "cara", image: "", isPrivate: true },
    ];

    const { rerender } = render(
      <MessageThread
        conversationId="g1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={null}
        isGroup={true}
        groupTitle={null}
        participants={participants}
        pendingParticipants={pendingParticipants}
        isPendingGroupInvite={true}
        onRespondToGroupInvite={onRespondToGroupInvite}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    expect(screen.getAllByText("Group chat").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /2 members/i }));
    expect(screen.getByText("Me (You)")).toBeInTheDocument();
    expect(screen.getByText("Pending approval (1)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close members list" }));
    expect(screen.queryByText("Pending approval (1)")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /2 members/i }));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText("Pending approval (1)")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Rename group chat" }));
    const titleInput = screen.getByLabelText("Edit group chat title");
    fireEvent.keyDown(titleInput, { key: "Escape" });
    expect(
      screen.queryByLabelText("Edit group chat title"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Rename group chat" }));
    const input2 = screen.getByLabelText("Edit group chat title");
    fireEvent.change(input2, { target: { value: "Design Team" } });
    fireEvent.keyDown(input2, { key: "Enter" });
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Title error");
    });

    fireEvent.click(screen.getByRole("button", { name: "Save group title" }));
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Group chat title updated.",
      );
      expect(screen.getAllByText("Design Team").length).toBeGreaterThanOrEqual(
        1,
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Approve & Join/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Invite failed");
    });

    fireEvent.click(screen.getByRole("button", { name: /Approve & Join/i }));
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith("Joined the group chat.");
    });

    // Decline group invite path
    rerender(
      <MessageThread
        conversationId="g1_decline"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={null}
        isGroup={true}
        groupTitle="Design Team"
        participants={participants}
        pendingParticipants={pendingParticipants}
        isPendingGroupInvite={true}
        onRespondToGroupInvite={onRespondToGroupInvite}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Decline/i }));
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Declined the group invite.",
      );
    });
  });

  it("opens add-members panel, filters following users, adds members, and handles leave & delete", async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValueOnce({
          users: [
            {
              id: "u4",
              name: "Dave",
              username: "dave",
              image: "",
              isPrivate: true,
            },
            {
              id: "u5",
              name: "Eve",
              username: "eve",
              image: "",
              isPrivate: false,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValueOnce({
          users: [
            {
              id: "u5",
              name: "Eve",
              username: "eve",
              image: "",
              isPrivate: false,
            },
          ],
        }),
      });

    const onAddGroupParticipants = vi
      .fn()
      .mockResolvedValueOnce({ success: false, message: "Add failed" })
      .mockResolvedValueOnce({
        success: true,
        pendingPrivateIds: ["u4"],
      })
      .mockResolvedValueOnce({
        success: true,
        pendingPrivateIds: [],
      });

    const onLeaveConversation = vi
      .fn()
      .mockResolvedValueOnce({ success: false, message: "Leave failed" })
      .mockResolvedValueOnce({ success: true });

    deleteConversationActionMock
      .mockResolvedValueOnce({ success: false, message: "Delete failed" })
      .mockResolvedValueOnce({ success: true });

    updateGroupTitleActionMock.mockResolvedValueOnce({
      success: true,
      title: "New Squad",
    });

    const groupParticipants: GroupParticipantSummary[] = [
      { id: "u1", name: "Me", username: "me", image: "", isPrivate: false },
    ];
    const emptyPending: GroupParticipantSummary[] = [];

    render(
      <MessageThread
        conversationId="g2"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={null}
        isGroup={true}
        groupTitle="Squad"
        participants={groupParticipants}
        pendingParticipants={emptyPending}
        onAddGroupParticipants={onAddGroupParticipants}
        onLeaveConversation={onLeaveConversation}
        initialMessages={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add participants" }));
    });

    await waitFor(() => {
      expect(screen.getByText("Dave")).toBeInTheDocument();
      expect(screen.getByText("Eve")).toBeInTheDocument();
    });

    // Save title from add-members panel
    fireEvent.change(
      screen.getByPlaceholderText("Group chat title (optional)..."),
      { target: { value: "New Squad" } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save title" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Group chat title updated.");

    // Filter with no matches, then match Dave
    const filterInput = screen.getByPlaceholderText(
      "Filter following by name or @username...",
    );
    fireEvent.change(filterInput, { target: { value: "zzzz" } });
    expect(
      screen.getByText("No matching following accounts."),
    ).toBeInTheDocument();

    fireEvent.change(filterInput, { target: { value: "dave" } });
    expect(screen.getByText("Dave")).toBeInTheDocument();

    // Check, uncheck, then re-check Dave
    const daveCheckbox = screen.getByRole("checkbox");
    fireEvent.click(daveCheckbox);
    fireEvent.click(daveCheckbox);
    fireEvent.click(daveCheckbox);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add 1 member(s)" }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Add failed");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add 1 member(s)" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith(
      "Group updated. 1 private account(s) sent for approval.",
    );

    // Re-open add-members panel and add public user (pendingCount === 0)
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add participants" }));
    });
    await waitFor(() => {
      expect(screen.getByText("Eve")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add 1 member(s)" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith(
      "Participants added to the group chat.",
    );

    // Leave group: cancel, fail, then succeed
    fireEvent.click(screen.getByRole("button", { name: "Leave conversation" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave conversation" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Leave failed");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("You left the group chat.");
    expect(pushMock).toHaveBeenCalledWith("/conversations");

    // Delete conversation: cancel, fail, then succeed
    fireEvent.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    const cancelButtons = screen.getAllByRole("button", { name: "Cancel" });
    fireEvent.click(cancelButtons[cancelButtons.length - 1]);
    fireEvent.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Delete failed");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Conversation deleted.");
  });

  it("handles group receipts, fallback handlers when optional props are omitted, and unsent messages", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValueOnce({
        users: [
          {
            id: "u4",
            name: "Dave",
            username: "dave",
            image: "",
            isPrivate: false,
          },
        ],
      }),
    });

    deleteConversationActionMock
      .mockResolvedValueOnce({ success: false, message: "Fallback leave err" })
      .mockResolvedValueOnce({ success: true });

    const groupParticipants: GroupParticipantSummary[] = [
      { id: "u1", name: "Me", username: "me", image: "", isPrivate: false },
      otherUser,
      { id: "u3", name: "Bob", username: "bob", image: "", isPrivate: false },
    ];
    const emptyPending: GroupParticipantSummary[] = [];

    render(
      <MessageThread
        conversationId="g3"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={null}
        isGroup={true}
        groupTitle="Team"
        participants={groupParticipants}
        pendingParticipants={emptyPending}
        isPendingGroupInvite={true}
        initialMessages={[
          makeMessage({
            id: "gm_partial",
            senderId: "u1",
            text: "Partial read",
            readBy: ["u2"],
            deliveredTo: ["u3"],
          }),
          makeMessage({
            id: "gm_all_read",
            senderId: "u1",
            text: "All read",
            readBy: ["u2", "u3"],
          }),
          makeMessage({
            id: "gm_delivered",
            senderId: "u1",
            text: "Delivered only",
            deliveredTo: ["u2"],
          }),
          makeMessage({
            id: "gm_unsent",
            senderId: "u2",
            text: "",
            isDeleted: true,
          }),
          makeMessage({
            id: "gm_pending",
            senderId: "u1",
            text: "Sending...",
            pending: true,
          }),
        ]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    expect(screen.getByText("This message was unsent")).toBeInTheDocument();
    expect(screen.getByLabelText("Sending message")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Read by 1/2" }));
    expect(screen.getByText("Read: Alice")).toBeInTheDocument();
    expect(screen.getByText("Delivered: Bob")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Read by 2/2" }));
    expect(screen.getByText("Read: Alice, Bob")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delivered to 1/2" }));
    expect(screen.getByText("Delivered: Alice")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Decline/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Group invite approval is not wired on this page yet.",
      );
    });

    fireEvent.click(
      screen.getAllByRole("button", { name: "Message options" })[0],
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete for me" }));
    });
    expect(toastInfoMock).toHaveBeenCalledWith(
      "Hidden locally; pass onDeleteMessageForMe to persist.",
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add participants" }));
    });
    await waitFor(() => {
      expect(screen.getByText("Dave")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add 1 member(s)" }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith(
      "Group member invites are not wired on this page yet.",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Close add members panel" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Leave conversation" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Fallback leave err");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("You left the group chat.");
  });

  it("handles message menu (toggle, outside click, scroll close, unsend success/fail, delete for me), receipts, pagination, and live sync", async () => {
    const onDeleteMessageForMe = vi
      .fn()
      .mockResolvedValueOnce({ success: false, message: "Hide failed" })
      .mockResolvedValueOnce({ success: true, conversationDeleted: true });

    unsendMessageActionMock
      .mockResolvedValueOnce({ success: false, message: "Unsend failed" })
      .mockResolvedValueOnce({ success: true });

    fetchMoreMessagesActionMock
      .mockResolvedValueOnce({
        success: true,
        messages: [
          null,
          { id: "invalid-msg" },
          makeMessage({
            id: "m_old",
            senderId: "u2",
            text: "Older message",
            media: [{ url: "https://example.com/a.png", key: "k1" }],
          }),
        ],
        nextCursor: { createdAt: "2026-12-29T00:00:00.000Z", id: "m_old" },
        hasMore: true,
      })
      .mockResolvedValueOnce({
        success: false,
        messages: [],
        nextCursor: null,
        hasMore: false,
      });

    const { container } = render(
      <MessageThread
        conversationId="conv1"
        currentUserId="u1"
        status="active"
        isRequestFromOther={false}
        otherUser={otherUser}
        onDeleteMessageForMe={onDeleteMessageForMe}
        initialMessages={[
          makeMessage({
            id: "m1",
            senderId: "u1",
            text: "Read msg",
            readBy: ["u2"],
          }),
          makeMessage({
            id: "m2",
            senderId: "u1",
            text: "Delivered msg",
            deliveredTo: ["u2"],
          }),
          makeMessage({
            id: "m3",
            senderId: "u1",
            text: "Sent msg",
          }),
        ]}
        initialNextCursor={{
          createdAt: "2026-12-30T00:00:00.000Z",
          id: "m1",
        }}
        initialHasMore={true}
      />,
    );

    // Receipt popover open, toggle close, and Escape close
    const readBtn = screen.getByRole("button", { name: "Read" });
    fireEvent.click(readBtn);
    expect(screen.getByText("Read: Alice")).toBeInTheDocument();
    fireEvent.click(readBtn);
    expect(screen.queryByText("Read: Alice")).not.toBeInTheDocument();
    fireEvent.click(readBtn);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Read: Alice")).not.toBeInTheDocument();

    // Load older messages + error stopping hasMore
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Load older messages" }),
      );
    });
    expect(screen.getByText("Older message")).toBeInTheDocument();

    await act(async () => {
      MockIntersectionObserver.instances.at(-1)?.trigger(true);
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Load older messages" }),
      ).not.toBeInTheDocument();
    });

    // Live sync: null lastMessageId is ignored, new lastMessageId refreshes
    const liveOpts = useLiveSyncMock.mock.calls.at(-1)?.[0] as {
      fetcher: (signal: AbortSignal) => Promise<unknown>;
      onSnapshot: (snap: {
        threadMeta?: { lastMessageId: string | null } | null;
      }) => void;
    };
    const controller = new AbortController();
    void liveOpts.fetcher(controller.signal);
    expect(fetchRealtimeSyncMock).toHaveBeenCalledWith(
      controller.signal,
      "conv1",
    );
    act(() => {
      liveOpts.onSnapshot({ threadMeta: { lastMessageId: null } });
    });
    expect(refreshMock).not.toHaveBeenCalled();
    act(() => {
      liveOpts.onSnapshot({ threadMeta: { lastMessageId: "m_new_remote" } });
    });
    expect(refreshMock).toHaveBeenCalled();

    // Message menu: toggle closed on second click, close on outside mousedown, close on scroll
    const optionButtons = screen.getAllByRole("button", {
      name: "Message options",
    });
    fireEvent.click(optionButtons[1]);
    expect(
      screen.getByRole("button", { name: "Delete for me" }),
    ).toBeInTheDocument();
    fireEvent.click(optionButtons[1]);
    expect(
      screen.queryByRole("button", { name: "Delete for me" }),
    ).not.toBeInTheDocument();

    fireEvent.click(optionButtons[1]);
    fireEvent.mouseDown(document.body);
    expect(
      screen.queryByRole("button", { name: "Delete for me" }),
    ).not.toBeInTheDocument();

    fireEvent.click(optionButtons[1]);
    const scrollEl = container.querySelector(".custom-scrollbar");
    if (scrollEl) fireEvent.scroll(scrollEl);
    expect(
      screen.queryByRole("button", { name: "Delete for me" }),
    ).not.toBeInTheDocument();

    // Unsend fails -> rolls back, then succeeds
    fireEvent.click(optionButtons[1]);
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Delete for everyone" }),
      );
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Unsend failed");

    fireEvent.click(
      screen.getAllByRole("button", { name: "Message options" })[1],
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Delete for everyone" }),
      );
    });
    expect(screen.getByText("This message was unsent")).toBeInTheDocument();

    // Delete for me -> fail then succeed with conversationDeleted
    fireEvent.click(
      screen.getAllByRole("button", { name: "Message options" })[1],
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete for me" }));
    });
    expect(toastErrorMock).toHaveBeenCalledWith("Hide failed");

    fireEvent.click(
      screen.getAllByRole("button", { name: "Message options" })[1],
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete for me" }));
    });
    expect(toastSuccessMock).toHaveBeenCalledWith(
      "All messages deleted — conversation removed.",
    );
    expect(pushMock).toHaveBeenCalledWith("/conversations");
  });
});
