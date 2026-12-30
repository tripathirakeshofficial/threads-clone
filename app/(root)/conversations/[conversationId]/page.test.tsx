import { render, screen } from "@testing-library/react";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  notFoundMock,
  getUserByClerkIdMock,
  getConversationByIdForUserMock,
  getPaginatedConversationsForUserMock,
  getPaginatedMessagesMock,
  addGroupParticipantsActionMock,
  deleteMessageForMeActionMock,
  leaveConversationActionMock,
  respondToGroupInviteActionMock,
  conversationListMock,
  messageThreadMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  notFoundMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getConversationByIdForUserMock: vi.fn(),
  getPaginatedConversationsForUserMock: vi.fn(),
  getPaginatedMessagesMock: vi.fn(),
  addGroupParticipantsActionMock: vi.fn(),
  deleteMessageForMeActionMock: vi.fn(),
  leaveConversationActionMock: vi.fn(),
  respondToGroupInviteActionMock: vi.fn(),
  conversationListMock: vi.fn(),
  messageThreadMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: currentUserMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  notFound: notFoundMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/message.actions", () => ({
  getConversationByIdForUser: getConversationByIdForUserMock,
  getPaginatedConversationsForUser: getPaginatedConversationsForUserMock,
  getPaginatedMessages: getPaginatedMessagesMock,
}));

vi.mock("@/lib/actions/message.actions", () => ({
  addGroupParticipantsAction: addGroupParticipantsActionMock,
  deleteMessageForMeAction: deleteMessageForMeActionMock,
  leaveConversationAction: leaveConversationActionMock,
  respondToGroupInviteAction: respondToGroupInviteActionMock,
}));

vi.mock("@/components/conversations/ConversationList", () => ({
  default: conversationListMock,
}));

vi.mock("@/components/conversations/MessageThread", () => ({
  default: messageThreadMock,
}));

import ConversationPage from "@/app/(root)/conversations/[conversationId]/page";

describe("app/(root)/conversations/[conversationId]/page", () => {
  const dbUserId = new Types.ObjectId();
  const convId = "conv_123";

  beforeEach(() => {
    vi.clearAllMocks();
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
    notFoundMock.mockImplementation(() => {
      throw new Error("NOT_FOUND");
    });
    conversationListMock.mockImplementation(() => (
      <div data-testid="conversation-list" />
    ));
    messageThreadMock.mockImplementation(() => (
      <div data-testid="message-thread" />
    ));
  });

  it("redirects when unauthenticated or missing user", async () => {
    currentUserMock.mockResolvedValueOnce(null);
    await expect(
      ConversationPage({ params: Promise.resolve({ conversationId: convId }) }),
    ).rejects.toThrow("REDIRECT:/sign-in");

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);
    await expect(
      ConversationPage({ params: Promise.resolve({ conversationId: convId }) }),
    ).rejects.toThrow("REDIRECT:/onboarding");
  });

  it("calls notFound when conversation is inaccessible or missing", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: dbUserId });
    getConversationByIdForUserMock.mockResolvedValueOnce(null);

    await expect(
      ConversationPage({ params: Promise.resolve({ conversationId: convId }) }),
    ).rejects.toThrow("NOT_FOUND");
  });

  it("renders ConversationList and MessageThread with hydrated data", async () => {
    const conv = {
      id: convId,
      status: "active" as const,
      isRequestFromOther: false,
      isGroup: false,
      groupTitle: null,
      participants: [
        {
          id: String(dbUserId),
          name: "Alice",
          username: "alice",
          image: "/alice.png",
          isPrivate: false,
        },
        {
          id: "u2",
          name: "Bob",
          username: "bob",
          image: "/bob.png",
          isPrivate: false,
        },
      ],
      pendingParticipants: [],
      isPendingGroupInvite: false,
      otherUser: {
        id: "u2",
        name: "Bob",
        username: "bob",
        image: "/bob.png",
        isPrivate: false,
      },
    };
    const history = {
      messages: [
        {
          id: "m1",
          conversationId: convId,
          senderId: String(dbUserId),
          text: "Hi",
          isDeleted: false,
          createdAt: "2026-12-26T10:00:00.000Z",
        },
      ],
      nextCursor: null,
      hasMore: false,
    };

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: dbUserId });
    getConversationByIdForUserMock.mockResolvedValueOnce(conv);
    getPaginatedConversationsForUserMock
      .mockResolvedValueOnce({
        conversations: [],
        nextCursor: null,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        conversations: [],
        nextCursor: null,
        hasMore: false,
      });
    getPaginatedMessagesMock.mockResolvedValueOnce(history);

    render(
      await ConversationPage({
        params: Promise.resolve({ conversationId: convId }),
      }),
    );

    expect(screen.getByTestId("conversation-list")).toBeInTheDocument();
    expect(screen.getByTestId("message-thread")).toBeInTheDocument();
    expect(messageThreadMock.mock.calls[0]?.[0]).toEqual({
      conversationId: convId,
      currentUserId: String(dbUserId),
      status: "active",
      isRequestFromOther: false,
      otherUser: conv.otherUser,
      initialMessages: history.messages,
      initialNextCursor: null,
      initialHasMore: false,
      isGroup: false,
      groupTitle: null,
      participants: conv.participants,
      pendingParticipants: [],
      isPendingGroupInvite: false,
      onDeleteMessageForMe: deleteMessageForMeActionMock,
      onAddGroupParticipants: addGroupParticipantsActionMock,
      onRespondToGroupInvite: respondToGroupInviteActionMock,
      onLeaveConversation: leaveConversationActionMock,
    });
  });
});
