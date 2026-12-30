import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { usePathnameMock, createThreadModalMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(),
  createThreadModalMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: usePathnameMock,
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

import Bottombar from "@/components/shared/Bottombar";

describe("components/shared/Bottombar", () => {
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

  it("renders all links with accessible labels and uses profileUrl for Profile", () => {
    render(<Bottombar profileUrl="/@alice" />);

    const homeLink = screen.getByRole("link", { name: /home/i });
    const searchLink = screen.getByRole("link", { name: /search/i });
    const messagesLink = screen.getByRole("link", { name: /messages/i });
    const savedLink = screen.getByRole("link", { name: /saved/i });
    const createLink = screen.getByRole("link", { name: /create thread/i });
    const profileLink = screen.getByRole("link", { name: /profile/i });

    expect(homeLink).toHaveAttribute("href", "/");
    expect(searchLink).toHaveAttribute("href", "/search");
    expect(messagesLink).toHaveAttribute("href", "/conversations");
    expect(savedLink).toHaveAttribute("href", "/saved");
    expect(createLink).toHaveAttribute("href", "/create-thread");
    expect(profileLink).toHaveAttribute("href", "/@alice");

    expect(homeLink).toHaveAttribute("aria-current", "page");
    expect(homeLink).toHaveClass("bg-primary-500");
    expect(searchLink).not.toHaveAttribute("aria-current");
    expect(
      screen.getByRole("button", { name: "Create thread" }),
    ).toBeInTheDocument();
    expect(createThreadModalMock).not.toHaveBeenCalled();
  });

  it("marks nested routes as active without activating the root Home link", () => {
    usePathnameMock.mockReturnValue("/search/users");

    render(<Bottombar profileUrl="/@alice" />);

    const homeLink = screen.getByRole("link", { name: /home/i });
    const searchLink = screen.getByRole("link", { name: /search/i });

    expect(searchLink).toHaveAttribute("aria-current", "page");
    expect(searchLink).toHaveClass("bg-primary-500");
    expect(homeLink).not.toHaveAttribute("aria-current");
    expect(homeLink).not.toHaveClass("bg-primary-500");
  });

  it("marks Saved and Conversations links active when matched", () => {
    usePathnameMock.mockReturnValue("/saved");
    const { rerender } = render(<Bottombar profileUrl="/@alice" />);

    expect(screen.getByRole("link", { name: /saved/i })).toHaveClass(
      "bg-primary-500",
    );

    usePathnameMock.mockReturnValue("/conversations/conv_1");
    rerender(<Bottombar profileUrl="/@alice" />);

    expect(screen.getByRole("link", { name: /messages/i })).toHaveClass(
      "bg-primary-500",
    );
  });

  it("renders unread activity and messages badges with 99+ clamp and active styling", () => {
    usePathnameMock.mockReturnValue("/activity");

    const { rerender } = render(
      <Bottombar
        profileUrl="/@alice"
        unreadActivityCount={120}
        unreadMessagesCount={4}
      />,
    );

    expect(screen.getByLabelText("120 unread activities")).toHaveTextContent(
      "99+",
    );
    expect(screen.getByLabelText("120 unread activities")).toHaveClass(
      "bg-white",
      "text-primary-500",
    );
    expect(screen.getByLabelText("4 unread conversations")).toHaveTextContent(
      "4",
    );
    expect(screen.getByLabelText("4 unread conversations")).toHaveClass(
      "bg-primary-500",
      "text-white",
    );

    usePathnameMock.mockReturnValue("/conversations");
    rerender(
      <Bottombar
        profileUrl="/@alice"
        unreadActivityCount={2}
        unreadMessagesCount={150}
      />,
    );

    expect(screen.getByLabelText("2 unread activities")).toHaveClass(
      "bg-primary-500",
      "text-white",
    );
    expect(screen.getByLabelText("4 unread conversations")).toHaveClass(
      "bg-white",
      "text-primary-500",
    );
  });

  it("marks the Profile link active when pathname matches profileUrl", () => {
    usePathnameMock.mockReturnValue("/@alice");

    render(<Bottombar profileUrl="/@alice" />);

    const profileLink = screen.getByRole("link", { name: /profile/i });
    expect(profileLink).toHaveAttribute("aria-current", "page");
    expect(profileLink).toHaveClass("bg-primary-500");
  });

  it("opens and closes CreateThreadModal when author props are provided", () => {
    const joinedCommunities = [
      { id: "c1", publicId: "devs", name: "Developers" },
    ];

    render(
      <Bottombar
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
