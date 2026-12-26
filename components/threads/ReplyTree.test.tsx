import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ReplyTree, { type ReplyTreeNode } from "./ReplyTree";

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

vi.mock("@/components/threads/ThreadCard", () => ({
  default: ({
    id,
    text,
    onReplyClick,
  }: {
    id: string;
    text: string;
    onReplyClick?: () => void;
  }) => (
    <div data-testid={`thread-card-${id}`}>
      <p>{text}</p>
      {onReplyClick && (
        <button type="button" onClick={onReplyClick}>
          Reply to {id}
        </button>
      )}
    </div>
  ),
}));

vi.mock("@/components/forms/ReplyComposer", () => ({
  default: ({
    threadId,
    placeholder,
    onSuccess,
  }: {
    threadId: string;
    placeholder?: string;
    onSuccess?: () => void;
  }) => (
    <div data-testid={`reply-composer-${threadId}`}>
      <span>{placeholder}</span>
      <button type="button" onClick={onSuccess}>
        Submit {threadId}
      </button>
    </div>
  ),
}));

const createMockNode = (
  overrides: Partial<ReplyTreeNode> & {
    id: string;
    text: string;
    username?: string;
    publicId?: string;
    replyCount?: number;
  },
): ReplyTreeNode => {
  const {
    id,
    text,
    username = "alice",
    publicId = "pub1234567890123",
    replyCount = 0,
    ...rest
  } = overrides;

  return {
    card: {
      id,
      publicId,
      text,
      media: [],
      createdAt: new Date("2026-12-26T00:00:00.000Z").toISOString(),
      author: {
        id: `author-${id}`,
        name: "Alice",
        username,
        image: "/avatar.png",
      },
      likeCount: 0,
      isLiked: false,
      repostCount: 0,
      isReposted: false,
      replyCount,
      isAuthor: false,
      latestReply: null,
      quotedThread: null,
    } as unknown as ReplyTreeNode["card"],
    depth: 1,
    canModerate: false,
    community: null,
    children: [],
    hasMoreReplies: false,
    ...rest,
  };
};

describe("ReplyTree", () => {
  it("renders nested replies recursively", () => {
    const tree: ReplyTreeNode[] = [
      createMockNode({
        id: "r1",
        text: "First level reply",
        depth: 1,
        children: [
          createMockNode({
            id: "r2",
            text: "Second level reply",
            depth: 2,
          }),
        ],
      }),
    ];

    render(<ReplyTree nodes={tree} canReply={true} />);

    expect(screen.getByText("First level reply")).toBeInTheDocument();
    expect(screen.getByText("Second level reply")).toBeInTheDocument();
  });

  it("opens inline composer, closes on Cancel, and closes on onSuccess", () => {
    const tree: ReplyTreeNode[] = [
      createMockNode({
        id: "r1",
        text: "Top reply",
        username: "rakesh",
      }),
    ];

    render(<ReplyTree nodes={tree} canReply={true} />);

    // Open composer
    fireEvent.click(screen.getByRole("button", { name: "Reply to r1" }));
    expect(screen.getByText("Replying to @rakesh")).toBeInTheDocument();
    expect(screen.getByTestId("reply-composer-r1")).toBeInTheDocument();

    // Close via Cancel
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("reply-composer-r1")).not.toBeInTheDocument();

    // Reopen and close via onSuccess
    fireEvent.click(screen.getByRole("button", { name: "Reply to r1" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit r1" }));
    expect(screen.queryByTestId("reply-composer-r1")).not.toBeInTheDocument();
  });

  it("does not pass onReplyClick when canReply is false", () => {
    const tree: ReplyTreeNode[] = [
      createMockNode({
        id: "r1",
        text: "Locked reply",
      }),
    ];

    render(<ReplyTree nodes={tree} canReply={false} />);

    expect(
      screen.queryByRole("button", { name: "Reply to r1" }),
    ).not.toBeInTheDocument();
  });

  it("renders Continue this thread link with proper singular/plural count", () => {
    const tree: ReplyTreeNode[] = [
      createMockNode({
        id: "r1",
        text: "Deep reply 1",
        username: "tedbingnew",
        publicId: "abc1234567890123",
        depth: 4,
        replyCount: 1,
        hasMoreReplies: true,
      }),
      createMockNode({
        id: "r2",
        text: "Deep reply 2",
        username: "tedbingnew",
        publicId: "xyz1234567890123",
        depth: 4,
        replyCount: 3,
        hasMoreReplies: true,
      }),
    ];

    render(<ReplyTree nodes={tree} canReply={true} />);

    const singularLink = screen.getByRole("link", {
      name: /Continue this thread \(1 reply\)/i,
    });
    expect(singularLink).toHaveAttribute(
      "href",
      "/@tedbingnew/thread/abc1234567890123",
    );

    const pluralLink = screen.getByRole("link", {
      name: /Continue this thread \(3 replies\)/i,
    });
    expect(pluralLink).toHaveAttribute(
      "href",
      "/@tedbingnew/thread/xyz1234567890123",
    );
  });
});
