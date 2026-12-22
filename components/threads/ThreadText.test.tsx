import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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

import ThreadText from "@/components/threads/ThreadText";

describe("components/threads/ThreadText", () => {
  it("renders verified mentions and hashtags as links and wraps plain text with threadHref", () => {
    render(
      <ThreadText
        text="Hello @Alice @ghost #NextJS world"
        mentions={["alice"]}
        threadHref="/@author/thread/pub_1"
      />,
    );

    expect(screen.getByRole("link", { name: "@Alice" })).toHaveAttribute(
      "href",
      "/@alice",
    );
    expect(screen.getByRole("link", { name: "#NextJS" })).toHaveAttribute(
      "href",
      "/search?q=%23nextjs&tab=threads",
    );
    expect(screen.getByRole("link", { name: "@ghost" })).toHaveAttribute(
      "href",
      "/@author/thread/pub_1",
    );

    const plainLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/@author/thread/pub_1");

    expect(plainLinks.map((link) => link.textContent)).toEqual([
      "Hello ",
      " @ghost ",
      " world",
    ]);
  });

  it("does not turn whitespace-only segments between adjacent tokens into links", () => {
    render(
      <ThreadText
        text="@alice #react"
        mentions={["alice"]}
        threadHref="/@author/thread/pub_1"
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveTextContent("@alice");
    expect(links[1]).toHaveTextContent("#react");
  });

  it("renders plain text without links when threadHref is omitted", () => {
    render(
      <ThreadText text="Reply to @alice about #nextjs" mentions={["alice"]} />,
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/@alice");
    expect(links[1]).toHaveAttribute("href", "/search?q=%23nextjs&tab=threads");
    expect(screen.getByText(/Reply to/)).toBeInTheDocument();
  });

  it("keeps all mentions plain text by default when mentions prop is omitted", () => {
    render(<ThreadText text="Ping @alice" />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Ping @alice")).toBeInTheDocument();
  });
});
