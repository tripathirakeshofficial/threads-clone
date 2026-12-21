import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { usePathnameMock, useSearchParamsMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(),
  useSearchParamsMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: usePathnameMock,
  useSearchParams: useSearchParamsMock,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    scroll,
    children,
    ...props
  }: {
    href: string;
    scroll?: boolean;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a
      href={href}
      data-scroll={scroll === undefined ? undefined : String(scroll)}
      {...props}
    >
      {children}
    </a>
  ),
}));

import CommunityTabs from "@/components/communities/CommunityTabs";

describe("components/communities/CommunityTabs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePathnameMock.mockReturnValue("/communities/comm_123");
    useSearchParamsMock.mockReturnValue(new URLSearchParams());
  });

  it("renders all tabs with pathname query hrefs, scroll=false, and defaults active tab to Threads", () => {
    render(<CommunityTabs />);

    expect(
      screen.getByRole("navigation", { name: "Community navigation" }),
    ).toBeInTheDocument();

    const threadsLink = screen.getByRole("link", { name: "Threads" });
    const membersLink = screen.getByRole("link", { name: "Members" });
    const aboutLink = screen.getByRole("link", { name: "About" });

    expect(threadsLink).toHaveAttribute(
      "href",
      "/communities/comm_123?tab=threads",
    );
    expect(membersLink).toHaveAttribute(
      "href",
      "/communities/comm_123?tab=members",
    );
    expect(aboutLink).toHaveAttribute(
      "href",
      "/communities/comm_123?tab=about",
    );

    expect(threadsLink).toHaveAttribute("data-scroll", "false");
    expect(membersLink).toHaveAttribute("data-scroll", "false");
    expect(aboutLink).toHaveAttribute("data-scroll", "false");

    expect(threadsLink).toHaveAttribute("aria-current", "page");
    expect(threadsLink).toHaveClass("text-light-1");
    expect(threadsLink.querySelector("span")).toBeInTheDocument();

    expect(membersLink).not.toHaveAttribute("aria-current");
    expect(membersLink).toHaveClass("text-gray-400");
    expect(membersLink.querySelector("span")).not.toBeInTheDocument();

    expect(aboutLink).not.toHaveAttribute("aria-current");
    expect(aboutLink).toHaveClass("text-gray-400");
    expect(aboutLink.querySelector("span")).not.toBeInTheDocument();
  });

  it("marks the Members tab active when tab=members", () => {
    useSearchParamsMock.mockReturnValue(new URLSearchParams("tab=members"));

    render(<CommunityTabs />);

    const threadsLink = screen.getByRole("link", { name: "Threads" });
    const membersLink = screen.getByRole("link", { name: "Members" });
    const aboutLink = screen.getByRole("link", { name: "About" });

    expect(membersLink).toHaveAttribute("aria-current", "page");
    expect(membersLink).toHaveClass("text-light-1");
    expect(membersLink.querySelector("span")).toBeInTheDocument();

    expect(threadsLink).not.toHaveAttribute("aria-current");
    expect(threadsLink.querySelector("span")).not.toBeInTheDocument();
    expect(aboutLink).not.toHaveAttribute("aria-current");
    expect(aboutLink.querySelector("span")).not.toBeInTheDocument();
  });

  it("marks the About tab active when tab=about", () => {
    useSearchParamsMock.mockReturnValue(new URLSearchParams("tab=about"));

    render(<CommunityTabs />);

    const aboutLink = screen.getByRole("link", { name: "About" });
    expect(aboutLink).toHaveAttribute("aria-current", "page");
    expect(aboutLink).toHaveClass("text-light-1");
    expect(aboutLink.querySelector("span")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Threads" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("leaves all tabs inactive when the tab query value is unrecognized", () => {
    useSearchParamsMock.mockReturnValue(new URLSearchParams("tab=unknown"));

    render(<CommunityTabs />);

    for (const name of ["Threads", "Members", "About"]) {
      const link = screen.getByRole("link", { name });
      expect(link).not.toHaveAttribute("aria-current");
      expect(link).toHaveClass("text-gray-400");
      expect(link.querySelector("span")).not.toBeInTheDocument();
    }
  });
});
