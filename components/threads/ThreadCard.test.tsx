import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  useThreadActionsMock,
  setErrorMessageMock,
  handleLikeMock,
  handleDeleteMock,
  dynamicState,
} = vi.hoisted(() => ({
  useThreadActionsMock: vi.fn(),
  setErrorMessageMock: vi.fn(),
  handleLikeMock: vi.fn(),
  handleDeleteMock: vi.fn(),
  dynamicState: {
    loader: undefined as (() => Promise<{ default: unknown }>) | undefined,
    options: undefined as { ssr?: boolean } | undefined,
  },
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    fill: _fill,
    ...props
  }: {
    src: string;
    alt: string;
    fill?: boolean;
    [key: string]: unknown;
  }) => <img src={src} alt={alt} {...props} />,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/threads/DeleteThreadDialog", () => ({
  default: () => null,
}));

vi.mock("next/dynamic", () => ({
  default: (
    loader: () => Promise<{ default: unknown }>,
    options?: { ssr?: boolean },
  ) => {
    dynamicState.loader = loader;
    dynamicState.options = options;

    const MockDeleteThreadDialog = ({
      open,
      isReply,
      isPending,
      errorMessage,
      onCancel,
      onConfirm,
    }: {
      open: boolean;
      isReply: boolean;
      isPending: boolean;
      errorMessage: string;
      onCancel: () => void;
      onConfirm: () => void;
    }) =>
      open ? (
        <div data-testid="delete-dialog" data-reply={String(isReply)}>
          {errorMessage && <span>{errorMessage}</span>}
          <button type="button" disabled={isPending} onClick={onCancel}>
            Cancel Delete
          </button>
          <button type="button" disabled={isPending} onClick={onConfirm}>
            Confirm Delete
          </button>
        </div>
      ) : null;

    return MockDeleteThreadDialog;
  },
}));

vi.mock("@/hooks/useThreadActions", () => ({
  useThreadActions: useThreadActionsMock,
}));

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return {
    ...actual,
    formatRelativeTime: vi.fn(() => "5m"),
  };
});

import ThreadCard from "@/components/threads/ThreadCard";

describe("components/threads/ThreadCard", () => {
  const createdAt = "2026-12-20T12:00:00.000Z";

  const baseProps = {
    id: "thread_1",
    publicId: "pub_123",
    isReply: false,
    text: "Hello Threads!",
    media: [],
    createdAt,
    authorId: "user_author",
    currentUserId: "user_viewer",
    likeCount: 3,
    isLiked: false,
    author: {
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
  };

  const defaultHookReturn = {
    errorMessage: "",
    setErrorMessage: setErrorMessageMock,
    likeCount: 3,
    isLiked: false,
    isDeletePending: false,
    isLikePending: false,
    handleLike: handleLikeMock,
    handleDelete: handleDeleteMock,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useThreadActionsMock.mockReturnValue(defaultHookReturn);
  });

  it("configures DeleteThreadDialog dynamic import with ssr disabled", async () => {
    expect(dynamicState.options).toEqual({ ssr: false });
    expect(dynamicState.loader).toBeTypeOf("function");

    const loadedModule = await dynamicState.loader?.();
    expect(loadedModule?.default).toBeDefined();
  });

  it("renders a root thread with profile links, thread link, timestamp, and like button", () => {
    render(<ThreadCard {...baseProps} />);

    expect(useThreadActionsMock).toHaveBeenCalledWith({
      id: "thread_1",
      isReply: false,
      isGuest: false,
      threadUrl: "/@alice/thread/pub_123",
      initialLikeCount: 3,
      initialIsLiked: false,
    });

    expect(
      screen.getByRole("link", { name: "Alice's profile" }),
    ).toHaveAttribute("href", "/@alice");
    expect(screen.getByRole("link", { name: "Alice" })).toHaveAttribute(
      "href",
      "/@alice",
    );
    expect(screen.getByText("@alice")).toBeInTheDocument();

    const timeEl = screen.getByText("5m");
    expect(timeEl).toHaveAttribute("datetime", createdAt);

    expect(
      screen.getByRole("link", { name: "Hello Threads!" }),
    ).toHaveAttribute("href", "/@alice/thread/pub_123");

    const likeButton = screen.getByRole("button", { name: "Like thread" });
    expect(likeButton).toBeEnabled();
    expect(likeButton).toHaveAttribute("aria-pressed", "false");
    expect(likeButton).toHaveTextContent("3");

    fireEvent.click(likeButton);
    expect(handleLikeMock).toHaveBeenCalledTimes(1);

    expect(
      screen.queryByRole("button", { name: "Delete" }),
    ).not.toBeInTheDocument();
  });

  it("renders reply text as plain text, uses fallback avatar, and omits invalid dateTime", () => {
    render(
      <ThreadCard
        {...baseProps}
        isReply
        createdAt="invalid-date"
        author={{ ...baseProps.author, image: "" }}
      />,
    );

    expect(
      screen.queryByRole("link", { name: "Hello Threads!" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Hello Threads!")).toBeInTheDocument();
    expect(screen.getByAltText("Alice's profile picture")).toHaveAttribute(
      "src",
      "/assets/profile.svg",
    );
    expect(screen.getByText("5m")).not.toHaveAttribute("datetime");
  });

  it("renders an image-only root thread with a single attachment", () => {
    render(
      <ThreadCard
        {...baseProps}
        text=""
        media={[{ url: "https://abc.ufs.sh/f/one.png", key: "k1" }]}
      />,
    );

    const attachment = screen.getByAltText("Thread attachment 1 by Alice");
    expect(attachment).toHaveAttribute("src", "https://abc.ufs.sh/f/one.png");
    expect(attachment.closest("a")).toHaveAttribute(
      "href",
      "/@alice/thread/pub_123",
    );
  });

  it("renders multiple attachments in a grid for root threads and replies", () => {
    const media = [
      { url: "https://abc.ufs.sh/f/one.png", key: "k1" },
      { url: "https://abc.ufs.sh/f/two.png", key: "k2" },
    ];

    const { rerender } = render(<ThreadCard {...baseProps} media={media} />);

    expect(screen.getByAltText("Thread attachment 1 by Alice")).toHaveAttribute(
      "src",
      "https://abc.ufs.sh/f/one.png",
    );
    expect(screen.getByAltText("Thread attachment 2 by Alice")).toHaveAttribute(
      "src",
      "https://abc.ufs.sh/f/two.png",
    );

    rerender(<ThreadCard {...baseProps} isReply media={media} />);

    const replyImg = screen.getByAltText("Thread attachment 1 by Alice");
    expect(replyImg.closest("a")).toBeNull();
  });

  it("disables the like button with guest label when currentUserId is empty", () => {
    render(<ThreadCard {...baseProps} currentUserId="" />);

    const likeButton = screen.getByRole("button", {
      name: "Sign in to like this thread",
    });
    expect(likeButton).toBeDisabled();
  });

  it("shows Unlike label and pressed state when thread is liked", () => {
    useThreadActionsMock.mockReturnValue({
      ...defaultHookReturn,
      likeCount: 4,
      isLiked: true,
    });

    render(<ThreadCard {...baseProps} isLiked />);

    const likeButton = screen.getByRole("button", { name: "Unlike thread" });
    expect(likeButton).toHaveAttribute("aria-pressed", "true");
    expect(likeButton).toHaveTextContent("♥");
    expect(likeButton).toHaveTextContent("4");
  });

  it("renders inline error alert when errorMessage is set and dialog is closed", () => {
    useThreadActionsMock.mockReturnValue({
      ...defaultHookReturn,
      errorMessage: "Failed to update like.",
    });

    render(<ThreadCard {...baseProps} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to update like.",
    );
  });

  it("allows the owner to open, cancel, and confirm the delete dialog", () => {
    handleDeleteMock.mockImplementation((onSuccess: () => void) => onSuccess());

    render(<ThreadCard {...baseProps} currentUserId="user_author" />);

    const deleteButton = screen.getByRole("button", { name: "Delete" });
    fireEvent.click(deleteButton);

    expect(setErrorMessageMock).toHaveBeenCalledWith("");
    expect(screen.getByTestId("delete-dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel Delete" }));
    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();

    fireEvent.click(deleteButton);
    fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));

    expect(handleDeleteMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();
  });

  it("disables Delete and marks Like aria-disabled while actions are pending", () => {
    useThreadActionsMock.mockReturnValue({
      ...defaultHookReturn,
      isDeletePending: true,
      isLikePending: true,
    });

    render(<ThreadCard {...baseProps} currentUserId="user_author" />);

    const likeButton = screen.getByRole("button", { name: "Like thread" });
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(likeButton).toBeEnabled();
    expect(likeButton).toHaveAttribute("aria-disabled", "true");
  });

  it("renders verified @mentions and #hashtags as links while keeping unverified mentions linked only to the thread", () => {
    render(
      <ThreadCard
        {...baseProps}
        text="Hi @bob and @ghost_user #NextJS"
        mentions={["bob"]}
      />,
    );

    expect(screen.getByRole("link", { name: "@bob" })).toHaveAttribute(
      "href",
      "/@bob",
    );
    expect(screen.getByRole("link", { name: "#NextJS" })).toHaveAttribute(
      "href",
      "/search?q=%23nextjs&tab=threads",
    );
    expect(
      screen.queryByRole("link", { name: "@ghost_user" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/and @ghost_user/)).toHaveAttribute(
      "href",
      "/@alice/thread/pub_123",
    );
  });
});
