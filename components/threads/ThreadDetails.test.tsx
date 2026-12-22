import { render, screen } from "@testing-library/react";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  notFoundMock,
  redirectMock,
  getUserByClerkIdMock,
  getThreadByPublicIdMock,
  getThreadRepliesMock,
  getCommunityByIdMock,
  getActiveCommunityMembershipMock,
  buildThreadCardDataMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirectMock: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
  getUserByClerkIdMock: vi.fn(),
  getThreadByPublicIdMock: vi.fn(),
  getThreadRepliesMock: vi.fn(),
  getCommunityByIdMock: vi.fn(),
  getActiveCommunityMembershipMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: currentUserMock,
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
  redirect: redirectMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getThreadByPublicId: getThreadByPublicIdMock,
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

vi.mock("@/components/threads/ThreadCard", () => ({
  default: ({
    id,
    text,
    isReply,
    canDelete,
  }: {
    id: string;
    text: string;
    isReply: boolean;
    canDelete?: boolean;
  }) => (
    <div
      data-testid={isReply ? "reply-card" : "root-card"}
      data-id={id}
      data-can-delete={String(Boolean(canDelete))}
    >
      {text}
    </div>
  ),
}));

vi.mock("@/components/forms/ReplyComposer", () => ({
  default: ({ threadId }: { threadId: string }) => (
    <div data-testid="reply-composer" data-thread-id={threadId} />
  ),
}));

import ThreadDetails from "@/components/threads/ThreadDetails";

describe("components/threads/ThreadDetails", () => {
  const validPublicId = "AbCdEfGh12345678";
  const userId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const communityId = new Types.ObjectId();
  const threadId = new Types.ObjectId();
  const replyId = new Types.ObjectId();

  const mockThread = {
    _id: threadId,
    publicId: validPublicId,
    text: "Root thread text",
    author: { _id: userId, name: "Alice", username: "alice", image: "" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    currentUserMock.mockResolvedValue({ id: "clerk_123" });
    getUserByClerkIdMock.mockResolvedValue({ _id: userId });
    getThreadByPublicIdMock.mockResolvedValue(mockThread);
    getThreadRepliesMock.mockResolvedValue([]);
  });

  it("calls notFound when username or publicId format is invalid", async () => {
    await expect(
      ThreadDetails({ username: "ab", publicId: validPublicId }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    await expect(
      ThreadDetails({ username: "alice_dev", publicId: "short" }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(notFoundMock).toHaveBeenCalledTimes(2);
    expect(currentUserMock).not.toHaveBeenCalled();
  });

  it("redirects to /sign-in when there is no authenticated Clerk user", async () => {
    currentUserMock.mockResolvedValue(null);

    await expect(
      ThreadDetails({ username: "Alice_Dev", publicId: validPublicId }),
    ).rejects.toThrow("NEXT_REDIRECT:/sign-in");

    expect(redirectMock).toHaveBeenCalledWith("/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects to /onboarding when the user profile does not exist in MongoDB", async () => {
    getUserByClerkIdMock.mockResolvedValue(null);

    await expect(
      ThreadDetails({ username: "Alice_Dev", publicId: validPublicId }),
    ).rejects.toThrow("NEXT_REDIRECT:/onboarding");

    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
    expect(getThreadByPublicIdMock).not.toHaveBeenCalled();
  });

  it("calls notFound when the thread is missing or its author is null", async () => {
    getThreadByPublicIdMock.mockResolvedValueOnce(null);

    await expect(
      ThreadDetails({ username: "Alice", publicId: validPublicId }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(getThreadByPublicIdMock).toHaveBeenCalledWith(
      validPublicId,
      "alice",
    );

    getThreadByPublicIdMock.mockResolvedValueOnce({
      ...mockThread,
      author: null,
    });

    await expect(
      ThreadDetails({ username: "Alice", publicId: validPublicId }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("calls notFound when a community thread references a missing community", async () => {
    getThreadByPublicIdMock.mockResolvedValueOnce({
      ...mockThread,
      communityId,
    });
    getCommunityByIdMock.mockResolvedValueOnce(null);

    await expect(
      ThreadDetails({ username: "Alice", publicId: validPublicId }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("renders private community lock card for non-members", async () => {
    getThreadByPublicIdMock.mockResolvedValueOnce({
      ...mockThread,
      communityId,
    });
    getCommunityByIdMock.mockResolvedValueOnce({
      _id: communityId,
      publicId: "secret-club",
      name: "Secret Club",
      visibility: "private",
      ownerId: { _id: ownerId },
    });
    getActiveCommunityMembershipMock.mockResolvedValueOnce(null);

    const ui = await ThreadDetails({
      username: "Alice",
      publicId: validPublicId,
    });
    render(ui);

    expect(screen.getByText("Private Community Thread")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Secret Club" })).toHaveAttribute(
      "href",
      "/communities/secret-club",
    );
    expect(getThreadRepliesMock).not.toHaveBeenCalled();
  });

  it("renders join prompt for non-members on a public community thread", async () => {
    getThreadByPublicIdMock.mockResolvedValueOnce({
      ...mockThread,
      communityId,
    });
    getCommunityByIdMock.mockResolvedValueOnce({
      _id: communityId,
      publicId: "ts-devs",
      name: "TypeScript Devs",
      visibility: "public",
      ownerId: { _id: ownerId },
    });
    getActiveCommunityMembershipMock.mockResolvedValueOnce(null);
    buildThreadCardDataMock.mockResolvedValueOnce([
      {
        id: threadId.toString(),
        publicId: validPublicId,
        isReply: false,
        text: "Root thread text",
      },
    ]);

    const ui = await ThreadDetails({
      username: "Alice",
      publicId: validPublicId,
    });
    render(ui);

    expect(screen.queryByTestId("reply-composer")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "TypeScript Devs" }),
    ).toHaveAttribute("href", "/communities/ts-devs");
  });

  it("enables moderation and reply composer for an active community moderator", async () => {
    getThreadByPublicIdMock.mockResolvedValueOnce({
      ...mockThread,
      communityId,
    });
    getCommunityByIdMock.mockResolvedValueOnce({
      _id: communityId,
      publicId: "ts-devs",
      name: "TypeScript Devs",
      visibility: "private",
      ownerId: { _id: ownerId },
    });
    getActiveCommunityMembershipMock.mockResolvedValueOnce({
      status: "active",
      role: "moderator",
    });
    buildThreadCardDataMock.mockResolvedValueOnce([
      {
        id: threadId.toString(),
        publicId: validPublicId,
        isReply: false,
        text: "Root thread text",
      },
    ]);

    const ui = await ThreadDetails({
      username: "Alice",
      publicId: validPublicId,
    });
    render(ui);

    expect(screen.getByTestId("root-card")).toHaveAttribute(
      "data-can-delete",
      "true",
    );
    expect(screen.getByTestId("reply-composer")).toBeInTheDocument();
  });

  it("renders the original thread, reply composer, and empty state when there are no replies", async () => {
    buildThreadCardDataMock.mockResolvedValue([
      {
        id: threadId.toString(),
        publicId: validPublicId,
        isReply: false,
        text: "Root thread text",
      },
    ]);

    const ui = await ThreadDetails({
      username: "Alice",
      publicId: validPublicId,
    });
    render(ui);

    expect(getThreadRepliesMock).toHaveBeenCalledWith(threadId.toString());
    expect(buildThreadCardDataMock).toHaveBeenCalledWith([mockThread], userId);

    expect(screen.getByRole("heading", { name: "Thread" })).toBeInTheDocument();
    expect(screen.getByTestId("root-card")).toHaveTextContent(
      "Root thread text",
    );
    expect(screen.getByTestId("reply-composer")).toHaveAttribute(
      "data-thread-id",
      threadId.toString(),
    );
    expect(
      screen.getByRole("heading", { name: "Replies (0)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No replies yet.")).toBeInTheDocument();
  });

  it("renders reply ThreadCards when replies exist", async () => {
    const mockReply = {
      _id: replyId,
      publicId: "Rep1234567890123",
      text: "First reply",
      author: { _id: userId, name: "Alice", username: "alice", image: "" },
    };

    getThreadRepliesMock.mockResolvedValue([mockReply]);
    buildThreadCardDataMock.mockResolvedValue([
      {
        id: threadId.toString(),
        publicId: validPublicId,
        isReply: false,
        text: "Root thread text",
      },
      {
        id: replyId.toString(),
        publicId: "Rep1234567890123",
        isReply: true,
        text: "First reply",
      },
    ]);

    const ui = await ThreadDetails({
      username: "Alice",
      publicId: validPublicId,
    });
    render(ui);

    expect(buildThreadCardDataMock).toHaveBeenCalledWith(
      [mockThread, mockReply],
      userId,
    );
    expect(
      screen.getByRole("heading", { name: "Replies (1)" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No replies yet.")).not.toBeInTheDocument();
    expect(screen.getByTestId("reply-card")).toHaveTextContent("First reply");
  });
});
