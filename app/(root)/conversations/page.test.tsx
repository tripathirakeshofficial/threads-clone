import { render, screen } from "@testing-library/react";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  getUserByClerkIdMock,
  getPaginatedConversationsForUserMock,
  conversationListMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getPaginatedConversationsForUserMock: vi.fn(),
  conversationListMock: vi.fn(),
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

vi.mock("@/database/actions/message.actions", () => ({
  getPaginatedConversationsForUser: getPaginatedConversationsForUserMock,
}));

vi.mock("@/components/conversations/ConversationList", () => ({
  default: conversationListMock,
}));

import ConversationsPage from "@/app/(root)/conversations/page";

describe("app/(root)/conversations/page", () => {
  const dbUserId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });
    conversationListMock.mockImplementation(() => (
      <div data-testid="conversation-list" />
    ));
  });

  it("redirects to /sign-in when unauthenticated", async () => {
    currentUserMock.mockResolvedValueOnce(null);

    await expect(ConversationsPage()).rejects.toThrow("REDIRECT:/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects to /onboarding when DB user is missing", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(ConversationsPage()).rejects.toThrow("REDIRECT:/onboarding");
    expect(getPaginatedConversationsForUserMock).not.toHaveBeenCalled();
  });

  it("loads inbox and requests pages and renders ConversationList and empty state", async () => {
    const inboxPage = {
      conversations: [{ id: "c1" }],
      nextCursor: { lastMessageAt: "2026-12-26T10:00:00.000Z", id: "c1" },
      hasMore: true,
    };
    const requestsPage = {
      conversations: [{ id: "c2" }],
      nextCursor: null,
      hasMore: false,
    };

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: dbUserId });
    getPaginatedConversationsForUserMock
      .mockResolvedValueOnce(inboxPage)
      .mockResolvedValueOnce(requestsPage);

    render(await ConversationsPage());

    expect(getPaginatedConversationsForUserMock).toHaveBeenNthCalledWith(
      1,
      dbUserId,
      "inbox",
      { limit: 20 },
    );
    expect(getPaginatedConversationsForUserMock).toHaveBeenNthCalledWith(
      2,
      dbUserId,
      "requests",
      { limit: 20 },
    );
    expect(screen.getByTestId("conversation-list")).toBeInTheDocument();
    expect(screen.getByText("Your conversations")).toBeInTheDocument();
    expect(conversationListMock.mock.calls[0]?.[0]).toEqual({
      inboxConversations: inboxPage.conversations,
      requestConversations: requestsPage.conversations,
      initialInboxCursor: inboxPage.nextCursor,
      initialInboxHasMore: true,
      initialRequestsCursor: null,
      initialRequestsHasMore: false,
    });
  });
});
