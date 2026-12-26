import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { threadComposerMock, quotedThreadCardMock } = vi.hoisted(() => ({
  threadComposerMock: vi.fn(),
  quotedThreadCardMock: vi.fn(),
}));

vi.mock("@/components/forms/ThreadComposer", () => ({
  default: (props: {
    quotedThreadId?: string;
    placeholder?: string;
    submitLabel?: string;
    onSuccess?: () => void;
  }) => {
    threadComposerMock(props);
    return (
      <div data-testid="thread-composer">
        <button type="button" onClick={props.onSuccess}>
          Trigger Success
        </button>
      </div>
    );
  },
}));

vi.mock("@/components/threads/QuotedThreadCard", () => ({
  default: (props: { quotedThread: unknown; interactive?: boolean }) => {
    quotedThreadCardMock(props);
    return <div data-testid="quoted-thread-card" />;
  },
}));

import QuoteThreadDialog from "@/components/threads/QuoteThreadDialog";

describe("components/threads/QuoteThreadDialog", () => {
  const quotedThread = {
    id: "thread_q1",
    publicId: "pub_q1",
    text: "Quoted body",
    media: [],
    createdAt: "2026-12-25T10:00:00.000Z",
    isUnavailable: false as const,
    author: {
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders dialog header, ThreadComposer, and non-interactive QuotedThreadCard when open", () => {
    const onOpenChange = vi.fn();

    render(
      <QuoteThreadDialog
        open
        onOpenChange={onOpenChange}
        quotedThread={quotedThread}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Quote thread" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Add your thoughts to @alice's thread."),
    ).toBeInTheDocument();

    expect(threadComposerMock).toHaveBeenCalledWith(
      expect.objectContaining({
        quotedThreadId: "thread_q1",
        placeholder: "Add a comment...",
        submitLabel: "Quote",
        onSuccess: expect.any(Function),
      }),
    );

    expect(quotedThreadCardMock).toHaveBeenCalledWith({
      quotedThread,
      interactive: false,
    });

    fireEvent.click(screen.getByRole("button", { name: "Trigger Success" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does not render dialog content when closed", () => {
    render(
      <QuoteThreadDialog
        open={false}
        onOpenChange={vi.fn()}
        quotedThread={quotedThread}
      />,
    );

    expect(
      screen.queryByRole("heading", { name: "Quote thread" }),
    ).not.toBeInTheDocument();
  });
});
