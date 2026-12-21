import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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

import SearchResultItem from "@/components/search/SearchResultItem";
import type { SearchResult } from "@/lib/validations/search";

describe("components/search/SearchResultItem", () => {
  const personResult: SearchResult = {
    type: "people",
    name: "Alice Johnson",
    username: "alice",
    image: "https://img.clerk.com/alice.png",
  };

  const usernameResult: SearchResult = {
    type: "usernames",
    name: "Alex Dev",
    username: "alex_dev",
    image: "",
  };

  const threadResult: SearchResult = {
    type: "threads",
    publicId: "th_123",
    text: "Line one\nLine two",
    createdAt: "2026-12-20T10:30:00.000Z",
    author: {
      name: "Bob Smith",
      username: "bob",
      image: "https://img.clerk.com/bob.png",
    },
  };

  it("renders a people result with the Person badge on the top tab", () => {
    render(<SearchResultItem result={personResult} activeTab="top" />);

    expect(screen.getByRole("article")).toBeInTheDocument();
    expect(screen.getByText("Person")).toBeInTheDocument();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/@alice");

    const avatar = screen.getByAltText("Alice Johnson's profile picture");
    expect(avatar).toHaveAttribute("src", "https://img.clerk.com/alice.png");
    expect(avatar).toHaveAttribute("width", "48");
    expect(avatar).toHaveAttribute("height", "48");
    expect(avatar).toHaveStyle({ width: "48px", height: "48px" });

    expect(screen.getByText("Alice Johnson")).toBeInTheDocument();
    expect(screen.getByText("@alice")).toBeInTheDocument();
  });

  it("renders a username result with the Username badge on the top tab and fallback avatar", () => {
    render(<SearchResultItem result={usernameResult} activeTab="top" />);

    expect(screen.getByText("Username")).toBeInTheDocument();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/@alex_dev");

    const avatar = screen.getByAltText("Alex Dev's profile picture");
    expect(avatar).toHaveAttribute("src", "/assets/profile.svg");
    expect(avatar).toHaveAttribute("width", "48");
    expect(avatar).toHaveAttribute("height", "48");

    expect(screen.getByText("Alex Dev")).toBeInTheDocument();
    expect(screen.getByText("@alex_dev")).toBeInTheDocument();
  });

  it("renders a thread result with the Thread badge, formatted date, and multiline text on the top tab", () => {
    const expectedDate = new Intl.DateTimeFormat("en", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(threadResult.createdAt));

    const { container } = render(
      <SearchResultItem result={threadResult} activeTab="top" />,
    );

    expect(screen.getByText("Thread")).toBeInTheDocument();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/@bob/thread/th_123");

    const avatar = screen.getByAltText("Bob Smith's profile picture");
    expect(avatar).toHaveAttribute("src", "https://img.clerk.com/bob.png");
    expect(avatar).toHaveAttribute("width", "40");
    expect(avatar).toHaveAttribute("height", "40");
    expect(avatar).toHaveStyle({ width: "40px", height: "40px" });

    expect(screen.getByText("Bob Smith")).toBeInTheDocument();
    expect(screen.getByText(`@bob · ${expectedDate}`)).toBeInTheDocument();
    expect(container.querySelector("p")?.textContent).toBe(
      "Line one\nLine two",
    );
  });

  it.each([
    { activeTab: "people" as const, result: personResult },
    { activeTab: "usernames" as const, result: usernameResult },
    { activeTab: "threads" as const, result: threadResult },
  ])(
    "hides the category badge when activeTab is $activeTab",
    ({ activeTab, result }) => {
      render(<SearchResultItem result={result} activeTab={activeTab} />);

      expect(
        screen.queryByText(/^(Person|Username|Thread)$/),
      ).not.toBeInTheDocument();
    },
  );

  it("falls back to the default avatar on image load error and ignores repeat errors", () => {
    render(<SearchResultItem result={personResult} activeTab="people" />);

    const avatar = screen.getByAltText("Alice Johnson's profile picture");
    expect(avatar).toHaveAttribute("src", "https://img.clerk.com/alice.png");

    fireEvent.error(avatar);
    expect(avatar).toHaveAttribute("src", "/assets/profile.svg");

    fireEvent.error(avatar);
    expect(avatar).toHaveAttribute("src", "/assets/profile.svg");
  });

  it("uses the fallback avatar for a thread author with no image and handles invalid dates", () => {
    render(
      <SearchResultItem
        result={{
          ...threadResult,
          createdAt: "not-a-valid-date",
          author: {
            ...threadResult.author,
            image: "",
          },
        }}
        activeTab="threads"
      />,
    );

    const avatar = screen.getByAltText("Bob Smith's profile picture");
    expect(avatar).toHaveAttribute("src", "/assets/profile.svg");
    expect(screen.getByText("@bob · Date unavailable")).toBeInTheDocument();
  });
});
