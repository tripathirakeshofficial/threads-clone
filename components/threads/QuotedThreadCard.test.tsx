import { render, screen } from "@testing-library/react";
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

vi.mock("@/lib/utils", () => ({
  formatRelativeTime: vi.fn(() => "2h"),
}));

import QuotedThreadCard, {
  type QuotedThreadCardData,
} from "@/components/threads/QuotedThreadCard";

describe("components/threads/QuotedThreadCard", () => {
  const createdAt = "2026-12-25T10:00:00.000Z";

  const availableQuotedThread: Extract<
    QuotedThreadCardData,
    { isUnavailable: false }
  > = {
    id: "thread_q1",
    publicId: "pub_q1",
    text: "Original quoted post",
    media: [],
    createdAt,
    isUnavailable: false,
    author: {
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
  };

  it("renders unavailable reason when the quoted thread is unavailable", () => {
    render(
      <QuotedThreadCard
        quotedThread={{
          id: "thread_deleted",
          isUnavailable: true,
          unavailableReason: "This thread is no longer available.",
        }}
      />,
    );

    expect(
      screen.getByText("This thread is no longer available."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders an interactive link card with author, timestamp, text, and single media attachment", () => {
    render(
      <QuotedThreadCard
        quotedThread={{
          ...availableQuotedThread,
          media: [{ url: "https://utfs.io/f/one.png", key: "k1" }],
        }}
      />,
    );

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/@alice/thread/pub_q1");
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("@alice")).toBeInTheDocument();
    expect(screen.getByText("Original quoted post")).toBeInTheDocument();
    expect(screen.getByText("2h")).toHaveAttribute("datetime", createdAt);
    expect(screen.getByAltText("Alice's profile picture")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );
    expect(screen.getByAltText("Quoted attachment 1 by Alice")).toHaveAttribute(
      "src",
      "https://utfs.io/f/one.png",
    );
  });

  it("renders non-interactive container, fallback avatar, omits invalid dateTime, and caps media at 2", () => {
    render(
      <QuotedThreadCard
        interactive={false}
        quotedThread={{
          ...availableQuotedThread,
          text: "   ",
          createdAt: "not-a-date",
          author: {
            name: "Bob",
            username: "bob",
            image: "",
          },
          media: [
            { url: "https://utfs.io/f/1.png", key: "" },
            { url: "https://utfs.io/f/2.png", key: "k2" },
            { url: "https://utfs.io/f/3.png", key: "k3" },
          ],
        }}
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByAltText("Bob's profile picture")).toHaveAttribute(
      "src",
      "/assets/profile.svg",
    );
    expect(screen.getByText("2h")).not.toHaveAttribute("datetime");
    expect(
      screen.getByAltText("Quoted attachment 1 by Bob"),
    ).toBeInTheDocument();
    expect(
      screen.getByAltText("Quoted attachment 2 by Bob"),
    ).toBeInTheDocument();
    expect(
      screen.queryByAltText("Quoted attachment 3 by Bob"),
    ).not.toBeInTheDocument();
  });

  it("handles omitted media array cleanly", () => {
    const { media: _media, ...withoutMedia } = availableQuotedThread;
    render(<QuotedThreadCard quotedThread={withoutMedia} />);

    expect(screen.getByText("Original quoted post")).toBeInTheDocument();
    expect(screen.queryByAltText(/Quoted attachment/i)).not.toBeInTheDocument();
  });
});
