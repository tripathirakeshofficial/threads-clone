import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { usePathnameMock, createThreadModalMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(),
  createThreadModalMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: usePathnameMock,
}));

vi.mock("@clerk/nextjs", () => ({
  SignOutButton: ({
    children,
    redirectUrl,
  }: {
    children: React.ReactNode;
    redirectUrl?: string;
  }) => (
    <div data-testid="sign-out-button" data-redirect-url={redirectUrl}>
      {children}
    </div>
  ),
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    ...props
  }: {
    src: string;
    alt: string;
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

vi.mock("@/components/shared/CreateThreadModal", () => ({
  default: createThreadModalMock,
}));

vi.mock("@/hooks/useLiveSync", () => ({
  useLiveSync: vi.fn(() => ({
    snapshot: null,
    isSyncing: false,
    error: null,
    refresh: vi.fn(),
  })),
}));

vi.mock("@/constants", () => ({
  sidebarLinks: [
    { imgURL: "/assets/home.svg", route: "/", label: "Home" },
    { imgURL: "/assets/search.svg", route: "/search", label: "Search" },
    { imgURL: "/assets/activity.svg", route: "/activity", label: "Activity" },
    {
      imgURL: "/assets/conversations.svg",
      route: "/conversations",
      label: "Messages",
    },
    { imgURL: "/assets/saved.svg", route: "/saved", label: "Saved" },
    {
      imgURL: "/assets/create.svg",
      route: "/create-thread",
      label: "Create Thread",
    },
    { imgURL: "/assets/user.svg", route: "/profile", label: "Profile" },
  ],
}));

import LeftSidebar from "@/components/shared/LeftSidebar";

describe("components/shared/LeftSidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePathnameMock.mockReturnValue("/");
    createThreadModalMock.mockImplementation(
      ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
        isOpen ? (
          <div data-testid="create-thread-modal">
            <button type="button" onClick={onClose}>
              Close modal
            </button>
          </div>
        ) : null,
    );
  });

  it("renders all links with full labels, profileUrl, and the logout button with redirectUrl", () => {
    render(<LeftSidebar profileUrl="/@alice" />);

    const homeLink = screen.getByRole("link", { name: /home/i });
    const searchLink = screen.getByRole("link", { name: /search/i });
    const savedLink = screen.getByRole("link", { name: /saved/i });
    const messagesLink = screen.getByRole("link", { name: /messages/i });
    const createLink = screen.getByRole("link", { name: /create thread/i });
    const profileLink = screen.getByRole("link", { name: /profile/i });

    expect(homeLink).toHaveAttribute("href", "/");
    expect(searchLink).toHaveAttribute("href", "/search");
    expect(savedLink).toHaveAttribute("href", "/saved");
    expect(messagesLink).toHaveAttribute("href", "/conversations");
    expect(createLink).toHaveAttribute("href", "/create-thread");
    expect(profileLink).toHaveAttribute("href", "/@alice");

    expect(screen.getByText("Create Thread")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create thread" }),
    ).toBeInTheDocument();
    expect(createThreadModalMock).not.toHaveBeenCalled();

    expect(homeLink).toHaveAttribute("aria-current", "page");
    expect(homeLink).toHaveClass("bg-primary-500");
    expect(searchLink).not.toHaveAttribute("aria-current");

    const signOut = screen.getByTestId("sign-out-button");
    expect(signOut).toBeInTheDocument();
    expect(signOut).toHaveAttribute("data-redirect-url", "/sign-in");
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument();
  });

  it("marks nested routes as active without activating the root Home link", () => {
    usePathnameMock.mockReturnValue("/search/threads");

    render(<LeftSidebar profileUrl="/@alice" />);

    const homeLink = screen.getByRole("link", { name: /home/i });
    const searchLink = screen.getByRole("link", { name: /search/i });

    expect(searchLink).toHaveAttribute("aria-current", "page");
    expect(searchLink).toHaveClass("bg-primary-500");
    expect(homeLink).not.toHaveAttribute("aria-current");
    expect(homeLink).not.toHaveClass("bg-primary-500");
  });

  it("marks the Profile link active when pathname matches profileUrl", () => {
    usePathnameMock.mockReturnValue("/@alice");

    render(<LeftSidebar profileUrl="/@alice" />);

    const profileLink = screen.getByRole("link", { name: /profile/i });
    expect(profileLink).toHaveAttribute("aria-current", "page");
    expect(profileLink).toHaveClass("bg-primary-500");
  });

  it("marks Settings active on /settings and nested /settings/* routes", () => {
    usePathnameMock.mockReturnValue("/settings/privacy");

    render(<LeftSidebar profileUrl="/@alice" />);

    const settingsLink = screen.getByRole("link", { name: /settings/i });
    expect(settingsLink).toHaveAttribute("aria-current", "page");
    expect(settingsLink).toHaveClass("bg-primary-500");
  });

  it("renders unread messages badge with 99+ clamp and active styling for activity & conversations", () => {
    usePathnameMock.mockReturnValue("/activity");

    const { rerender } = render(
      <LeftSidebar
        profileUrl="/@alice"
        unreadActivityCount={4}
        unreadMessagesCount={150}
      />,
    );

    expect(screen.getByLabelText("4 unread activities")).toHaveClass(
      "bg-white",
      "text-primary-500",
    );
    expect(screen.getByLabelText("150 unread conversations")).toHaveTextContent(
      "99+",
    );

    usePathnameMock.mockReturnValue("/conversations");
    rerender(
      <LeftSidebar
        profileUrl="/@alice"
        unreadActivityCount={0}
        unreadMessagesCount={2}
      />,
    );

    expect(screen.getByLabelText("150 unread conversations")).toHaveClass(
      "bg-white",
      "text-primary-500",
    );
  });

  it("renders unread activity badge, clamps at 99+, and syncs via threads:activity-read", () => {
    const { rerender } = render(
      <LeftSidebar profileUrl="/@alice" unreadActivityCount={3} />,
    );

    expect(screen.getByLabelText("3 unread activities")).toHaveTextContent("3");

    // Delta decrement
    act(() => {
      fireEvent(
        window,
        new CustomEvent("threads:activity-read", { detail: { delta: -1 } }),
      );
    });
    expect(screen.getByLabelText("2 unread activities")).toHaveTextContent("2");

    // Explicit unreadCount
    act(() => {
      fireEvent(
        window,
        new CustomEvent("threads:activity-read", {
          detail: { unreadCount: 120 },
        }),
      );
    });
    expect(screen.getByLabelText("120 unread activities")).toHaveTextContent(
      "99+",
    );

    // Fallback reset to 0 when event has no detail
    act(() => {
      fireEvent(window, new CustomEvent("threads:activity-read"));
    });
    expect(
      screen.queryByLabelText(/unread activities/i),
    ).not.toBeInTheDocument();

    // Prop updates still sync
    rerender(<LeftSidebar profileUrl="/@alice" unreadActivityCount={5} />);
    expect(screen.getByLabelText("5 unread activities")).toHaveTextContent("5");
  });

  it("opens and closes CreateThreadModal when author props are provided", () => {
    const joinedCommunities = [
      { id: "c1", publicId: "devs", name: "Developers" },
    ];

    render(
      <LeftSidebar
        profileUrl="/@alice"
        authorId="user_1"
        authorUsername="alice"
        authorImage="https://img.clerk.com/alice.png"
        joinedCommunities={joinedCommunities}
      />,
    );

    expect(screen.queryByTestId("create-thread-modal")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create thread" }));

    expect(screen.getByTestId("create-thread-modal")).toBeInTheDocument();
    expect(createThreadModalMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isOpen: true,
        authorId: "user_1",
        authorUsername: "alice",
        authorImage: "https://img.clerk.com/alice.png",
        joinedCommunities,
      }),
      undefined,
    );

    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));

    expect(screen.queryByTestId("create-thread-modal")).not.toBeInTheDocument();
  });
});
