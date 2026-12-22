import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  notFoundMock,
  getUserByClerkIdMock,
  getThreadByIdMock,
  getThreadRepliesMock,
  getCommunityByIdMock,
  getActiveCommunityMembershipMock,
  buildThreadCardDataMock,
  replyComposerMock,
  threadCardMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  notFoundMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getThreadByIdMock: vi.fn(),
  getThreadRepliesMock: vi.fn(),
  getCommunityByIdMock: vi.fn(),
  getActiveCommunityMembershipMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
  replyComposerMock: vi.fn(),
  threadCardMock: vi.fn(),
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

vi.mock("@/database/actions/thread.actions", () => ({
  getThreadById: getThreadByIdMock,
  getThreadReplies: getThreadRepliesMock,
}));

vi.mock("@/database/actions/community.actions", () => ({
  getCommunityById: getCommunityByIdMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getActiveCommunityMembership: getActiveCommunityMembershipMock,
}));

vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

vi.mock("@/components/forms/ReplyComposer", () => ({
  default: replyComposerMock,
}));

vi.mock("@/components/threads/ThreadCard", () => ({
  default: threadCardMock,
}));

import ThreadPage from "@/app/(root)/thread/[threadId]/page";

const validId = "507f1f77bcf86cd799439011";
const upperHexId = "507F1F77BCF86CD799439011";

describe("app/(root)/thread/[threadId]/page", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    notFoundMock.mockImplementation(() => {
      throw new Error("NEXT_NOT_FOUND");
    });
    replyComposerMock.mockImplementation(
      ({ threadId }: { threadId: string }) => (
        <div data-testid="reply-composer" data-thread-id={threadId} />
      ),
    );
    threadCardMock.mockImplementation(
      ({ id, text }: { id: string; text?: string }) => (
        <article data-testid="thread-card" data-id={id}>
          {text}
        </article>
      ),
    );
  });

  it.each(["short", `${validId}0`, "507f1f77bcf86cd79943901g"])(
    "calls notFound for malformed threadId %s before auth checks",
    async (threadId) => {
      await expect(
        ThreadPage({ params: Promise.resolve({ threadId }) }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFoundMock).toHaveBeenCalledTimes(1);
      expect(currentUserMock).not.toHaveBeenCalled();
      expect(getThreadByIdMock).not.toHaveBeenCalled();
    },
  );

  it("redirects signed-out visitors to /sign-in", async () => {
    currentUserMock.mockResolvedValueOnce(null);

    await expect(
      ThreadPage({ params: Promise.resolve({ threadId: validId }) }),
    ).rejects.toThrow("NEXT_REDIRECT:/sign-in");
    expect(redirectMock).toHaveBeenCalledWith("/sign-in");
  });

  it("redirects users without a database profile to /onboarding", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(
      ThreadPage({ params: Promise.resolve({ threadId: validId }) }),
    ).rejects.toThrow("NEXT_REDIRECT:/onboarding");
    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_1");
    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
    expect(getThreadByIdMock).not.toHaveBeenCalled();
  });

  it.each([null, { _id: validId, text: "Orphaned", author: null }])(
    "calls notFound when thread is missing or lacks an author",
    async (thread) => {
      currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
      getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
      getThreadByIdMock.mockResolvedValueOnce(thread);

      await expect(
        ThreadPage({ params: Promise.resolve({ threadId: validId }) }),
      ).rejects.toThrow("NEXT_NOT_FOUND");
      expect(getThreadRepliesMock).not.toHaveBeenCalled();
    },
  );

  it("calls notFound when a community thread references a missing community", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getThreadByIdMock.mockResolvedValueOnce({
      _id: validId,
      text: "Community post",
      author: { _id: "a1" },
      communityId: "comm_obj_1",
    });
    getCommunityByIdMock.mockResolvedValueOnce(null);

    await expect(
      ThreadPage({ params: Promise.resolve({ threadId: validId }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getThreadRepliesMock).not.toHaveBeenCalled();
  });

  it("renders private community lock card for non-members", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getThreadByIdMock.mockResolvedValueOnce({
      _id: validId,
      text: "Secret post",
      author: { _id: "a1" },
      communityId: "comm_obj_1",
    });
    getCommunityByIdMock.mockResolvedValueOnce({
      _id: "comm_obj_1",
      publicId: "secret-club",
      name: "Secret Club",
      visibility: "private",
      ownerId: { _id: "owner_1" },
    });
    getActiveCommunityMembershipMock.mockResolvedValueOnce(null);

    render(
      await ThreadPage({ params: Promise.resolve({ threadId: validId }) }),
    );

    expect(screen.getByText("Private Community Thread")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Secret Club" })).toHaveAttribute(
      "href",
      "/communities/secret-club",
    );
    expect(getThreadRepliesMock).not.toHaveBeenCalled();
  });

  it("renders join prompt instead of reply composer for non-members on a public community thread", async () => {
    const rawThread = {
      _id: validId,
      text: "Public community post",
      author: { _id: "a1" },
      communityId: "comm_obj_1",
    };
    const rootCard = { id: validId, text: "Public community post" };

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getThreadByIdMock.mockResolvedValueOnce(rawThread);
    getCommunityByIdMock.mockResolvedValueOnce({
      _id: "comm_obj_1",
      publicId: "ts-devs",
      name: "TypeScript Devs",
      visibility: "public",
      ownerId: { _id: "owner_1" },
    });
    getActiveCommunityMembershipMock.mockResolvedValueOnce(null);
    getThreadRepliesMock.mockResolvedValueOnce([]);
    buildThreadCardDataMock.mockResolvedValueOnce([rootCard]);

    render(
      await ThreadPage({ params: Promise.resolve({ threadId: validId }) }),
    );

    expect(screen.queryByTestId("reply-composer")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "TypeScript Devs" }),
    ).toHaveAttribute("href", "/communities/ts-devs");
    expect(threadCardMock.mock.calls[0][0]).toEqual({
      ...rootCard,
      community: { publicId: "ts-devs", name: "TypeScript Devs" },
      canDelete: false,
      latestReply: null,
    });
  });

  it("accepts uppercase hex IDs and renders empty replies state", async () => {
    const rawThread = { _id: upperHexId, text: "Root", author: { _id: "a1" } };
    const rootCard = { id: upperHexId, text: "Root" };

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getThreadByIdMock.mockResolvedValueOnce(rawThread);
    getThreadRepliesMock.mockResolvedValueOnce([]);
    buildThreadCardDataMock.mockResolvedValueOnce([rootCard]);

    render(
      await ThreadPage({ params: Promise.resolve({ threadId: upperHexId }) }),
    );

    expect(getThreadByIdMock).toHaveBeenCalledWith(upperHexId);
    expect(getThreadRepliesMock).toHaveBeenCalledWith(upperHexId);
    expect(buildThreadCardDataMock).toHaveBeenCalledWith([rawThread], "user_1");
    expect(
      screen.getByRole("heading", { level: 1, name: "Thread" }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("thread-card")).toHaveLength(1);
    expect(screen.getByTestId("reply-composer")).toHaveAttribute(
      "data-thread-id",
      upperHexId,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Replies (0)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No replies yet.")).toBeInTheDocument();
  });

  it("renders the original thread, reply composer, and all replies", async () => {
    const rawThread = { _id: validId, text: "Root", author: { _id: "a1" } };
    const rawReplies = [{ _id: "r1" }, { _id: "r2" }];
    const rootCard = { id: validId, text: "Root thread" };
    const replyCards = [
      { id: "r1", text: "First reply" },
      { id: "r2", text: "Second reply" },
    ];

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getThreadByIdMock.mockResolvedValueOnce(rawThread);
    getThreadRepliesMock.mockResolvedValueOnce(rawReplies);
    buildThreadCardDataMock.mockResolvedValueOnce([rootCard, ...replyCards]);

    render(
      await ThreadPage({ params: Promise.resolve({ threadId: validId }) }),
    );

    expect(buildThreadCardDataMock).toHaveBeenCalledWith(
      [rawThread, ...rawReplies],
      "user_1",
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Replies (2)" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No replies yet.")).not.toBeInTheDocument();

    const cards = screen.getAllByTestId("thread-card");
    expect(cards).toHaveLength(3);
    expect(threadCardMock.mock.calls[0][0]).toEqual({
      ...rootCard,
      community: null,
      canDelete: false,
      latestReply: null,
    });
    expect(threadCardMock.mock.calls[1][0]).toEqual({
      ...replyCards[0],
      canDelete: false,
    });
    expect(threadCardMock.mock.calls[2][0]).toEqual({
      ...replyCards[1],
      canDelete: false,
    });
  });
});
