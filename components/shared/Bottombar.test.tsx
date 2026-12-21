import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(),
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

vi.mock("@/constants", () => ({
  sidebarLinks: [
    { imgURL: "/assets/home.svg", route: "/", label: "Home" },
    { imgURL: "/assets/search.svg", route: "/search", label: "Search" },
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
  });

  it("renders all links, uses profileUrl for Profile, and displays only the first word of each label", () => {
    render(<Bottombar profileUrl="/@alice" />);

    const homeLink = screen.getByRole("link", { name: /home/i });
    const searchLink = screen.getByRole("link", { name: /search/i });
    const createLink = screen.getByRole("link", { name: /create/i });
    const profileLink = screen.getByRole("link", { name: /profile/i });

    expect(homeLink).toHaveAttribute("href", "/");
    expect(searchLink).toHaveAttribute("href", "/search");
    expect(createLink).toHaveAttribute("href", "/create-thread");
    expect(profileLink).toHaveAttribute("href", "/@alice");

    expect(screen.getByText("Create")).toBeInTheDocument();
    expect(screen.queryByText("Create Thread")).not.toBeInTheDocument();

    expect(homeLink).toHaveAttribute("aria-current", "page");
    expect(homeLink).toHaveClass("bg-primary-500");
    expect(searchLink).not.toHaveAttribute("aria-current");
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

  it("marks the Profile link active when pathname matches profileUrl", () => {
    usePathnameMock.mockReturnValue("/@alice");

    render(<Bottombar profileUrl="/@alice" />);

    const profileLink = screen.getByRole("link", { name: /profile/i });
    expect(profileLink).toHaveAttribute("aria-current", "page");
    expect(profileLink).toHaveClass("bg-primary-500");
  });
});
