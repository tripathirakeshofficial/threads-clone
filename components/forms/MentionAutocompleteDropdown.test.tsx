import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

import MentionAutocompleteDropdown from "@/components/forms/MentionAutocompleteDropdown";

describe("components/forms/MentionAutocompleteDropdown", () => {
  const onSelect = vi.fn();
  const onActiveIndexChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading states for mentions and hashtags", () => {
    const { rerender } = render(
      <MentionAutocompleteDropdown
        id="list-1"
        query="@ali"
        suggestions={[]}
        activeIndex={0}
        isLoading
        error=""
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(screen.getByText("Searching users...")).toBeInTheDocument();

    rerender(
      <MentionAutocompleteDropdown
        id="list-1"
        query="#nex"
        suggestions={[]}
        activeIndex={0}
        isLoading
        error=""
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(screen.getByText("Searching hashtags...")).toBeInTheDocument();
  });

  it("renders an error alert when error is present", () => {
    render(
      <MentionAutocompleteDropdown
        id="list-1"
        query="@ali"
        suggestions={[]}
        activeIndex={0}
        isLoading={false}
        error="Unable to load user suggestions."
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to load user suggestions.",
    );
  });

  it("shows empty message for mentions and renders nothing for unmatched hashtags", () => {
    const { rerender, container } = render(
      <MentionAutocompleteDropdown
        id="list-1"
        query="ali"
        suggestions={[]}
        activeIndex={0}
        isLoading={false}
        error=""
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(screen.getByText('No users found for "@ali".')).toBeInTheDocument();

    rerender(
      <MentionAutocompleteDropdown
        id="list-1"
        query="#brandnew"
        suggestions={[]}
        activeIndex={0}
        isLoading={false}
        error=""
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("renders mention suggestions, scrolls the active option into view, and handles mouse interactions", () => {
    const scrollIntoViewMock = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    const suggestions = [
      {
        type: "mention" as const,
        name: "Alice",
        username: "alice",
        image: "https://img.clerk.com/alice.png",
      },
      {
        type: "mention" as const,
        name: "Bob",
        username: "bob",
        image: "",
      },
    ];

    const { rerender } = render(
      <MentionAutocompleteDropdown
        id="list-1"
        query="@ali"
        suggestions={suggestions}
        activeIndex={0}
        isLoading={false}
        error=""
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(
      screen.getByRole("listbox", { name: "Mention suggestions" }),
    ).toBeInTheDocument();
    expect(screen.getByAltText("Bob's profile picture")).toHaveAttribute(
      "src",
      "/assets/profile.svg",
    );
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ block: "nearest" });

    const bobButton = screen.getByRole("button", { name: /Bob/ });
    const mouseDownEvent = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    bobButton.dispatchEvent(mouseDownEvent);
    expect(mouseDownEvent.defaultPrevented).toBe(true);

    fireEvent.mouseEnter(bobButton);
    expect(onActiveIndexChange).toHaveBeenCalledWith(1);

    fireEvent.click(bobButton);
    expect(onSelect).toHaveBeenCalledWith("bob");

    rerender(
      <MentionAutocompleteDropdown
        id="list-1"
        query="@ali"
        suggestions={suggestions}
        activeIndex={1}
        isLoading={false}
        error=""
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(screen.getAllByRole("option")[1]).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(scrollIntoViewMock).toHaveBeenCalledTimes(2);
  });

  it("renders hashtag suggestions with singular/plural thread counts and selects tag on click", () => {
    render(
      <MentionAutocompleteDropdown
        id="list-2"
        query="#nex"
        suggestions={[
          { type: "hashtag", tag: "nextjs", count: 1 },
          { type: "hashtag", tag: "nextauth", count: 4 },
        ]}
        activeIndex={0}
        isLoading={false}
        error=""
        onSelect={onSelect}
        onActiveIndexChange={onActiveIndexChange}
      />,
    );

    expect(
      screen.getByRole("listbox", { name: "Hashtag suggestions" }),
    ).toBeInTheDocument();
    expect(screen.getByText("#nextjs")).toBeInTheDocument();
    expect(screen.getByText("1 thread")).toBeInTheDocument();
    expect(screen.getByText("#nextauth")).toBeInTheDocument();
    expect(screen.getByText("4 threads")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /#nextauth/ }));
    expect(onSelect).toHaveBeenCalledWith("nextauth");
  });
});
