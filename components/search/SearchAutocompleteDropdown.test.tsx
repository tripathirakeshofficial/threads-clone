import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  onRetryMock,
  onNavigateToSearchMock,
  onNavigateToProfileMock,
  onNavigateToThreadMock,
} = vi.hoisted(() => ({
  onRetryMock: vi.fn(),
  onNavigateToSearchMock: vi.fn(),
  onNavigateToProfileMock: vi.fn(),
  onNavigateToThreadMock: vi.fn(),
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

vi.mock("@/components/ui/command", () => ({
  Command: ({
    shouldFilter,
    className,
    children,
  }: {
    shouldFilter?: boolean;
    className?: string;
    children: React.ReactNode;
  }) => (
    <div
      data-testid="command"
      data-should-filter={
        shouldFilter === undefined ? undefined : String(shouldFilter)
      }
      className={className}
    >
      {children}
    </div>
  ),
  CommandList: ({
    className,
    children,
  }: {
    className?: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="command-list" className={className}>
      {children}
    </div>
  ),
  CommandEmpty: ({
    className,
    children,
  }: {
    className?: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="command-empty" className={className}>
      {children}
    </div>
  ),
  CommandGroup: ({
    className,
    children,
  }: {
    className?: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="command-group" className={className}>
      {children}
    </div>
  ),
  CommandItem: ({
    value,
    onSelect,
    className,
    children,
  }: {
    value?: string;
    onSelect?: () => void;
    className?: string;
    children: React.ReactNode;
  }) => (
    <div
      role="option"
      aria-selected={false}
      data-value={value}
      className={className}
      onClick={() => onSelect?.()}
    >
      {children}
    </div>
  ),
}));

import SearchAutocompleteDropdown from "@/components/search/SearchAutocompleteDropdown";
import type {
  SearchPersonResult,
  SearchThreadResult,
  SearchUsernameResult,
} from "@/types/search";

describe("components/search/SearchAutocompleteDropdown", () => {
  const samplePeople: SearchPersonResult[] = [
    {
      type: "people",
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
    {
      type: "people",
      name: "Alan",
      username: "alan",
      image: "",
    },
  ];

  const sampleUsernames: SearchUsernameResult[] = [
    {
      type: "usernames",
      name: "Alex Dev",
      username: "alex_dev",
      image: "",
    },
  ];

  const sampleThreads: SearchThreadResult[] = [
    {
      type: "threads",
      publicId: "th_1",
      text: "Next.js App Router notes",
      createdAt: "2026-12-20T10:00:00.000Z",
      author: {
        name: "Bob",
        username: "bob",
        image: "https://img.clerk.com/bob.png",
      },
    },
    {
      type: "threads",
      publicId: "th_2",
      text: "Orphaned thread content",
      createdAt: "2026-12-20T11:00:00.000Z",
      author: null,
    },
  ];

  const defaultProps = {
    normalizedSearchTerm: "al",
    canSearch: true,
    isLoading: false,
    error: "",
    hasResults: true,
    people: samplePeople,
    usernames: sampleUsernames,
    threads: sampleThreads,
    onRetry: onRetryMock,
    onNavigateToSearch: onNavigateToSearchMock,
    onNavigateToProfile: onNavigateToProfileMock,
    onNavigateToThread: onNavigateToThreadMock,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("disables built-in command filtering and shows loading state with precedence over error and results", () => {
    const { container } = render(
      <SearchAutocompleteDropdown
        {...defaultProps}
        isLoading
        error="Failed to search."
      />,
    );

    expect(screen.getByTestId("command")).toHaveAttribute(
      "data-should-filter",
      "false",
    );

    const loadingText = screen.getByText("Searching...");
    expect(loadingText).toHaveAttribute("aria-live", "polite");
    expect(container.querySelector("svg")).toBeInTheDocument();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("People")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /See all results/i }),
    ).not.toBeInTheDocument();
  });

  it("shows error alert with retry button and hides results and footer when error is set", () => {
    render(
      <SearchAutocompleteDropdown
        {...defaultProps}
        error="Unable to load suggestions."
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Unable to load suggestions.");

    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(onRetryMock).toHaveBeenCalledTimes(1);

    expect(screen.queryByText("People")).not.toBeInTheDocument();
    expect(screen.queryByTestId("command-empty")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /See all results/i }),
    ).not.toBeInTheDocument();
  });

  it("renders empty state with the footer link when canSearch is true", () => {
    render(
      <SearchAutocompleteDropdown
        {...defaultProps}
        normalizedSearchTerm="missing"
        hasResults={false}
        people={[]}
        usernames={[]}
        threads={[]}
      />,
    );

    expect(screen.getByTestId("command-empty")).toHaveTextContent(
      'No results found for "missing".',
    );

    const seeAllResultsButton = screen.getByRole("button", {
      name: 'See all results for "missing"',
    });
    fireEvent.click(seeAllResultsButton);

    expect(onNavigateToSearchMock).toHaveBeenCalledTimes(1);
    expect(onNavigateToSearchMock).toHaveBeenCalledWith();
  });

  it("hides the footer link when canSearch is false", () => {
    render(
      <SearchAutocompleteDropdown
        {...defaultProps}
        canSearch={false}
        hasResults={false}
        people={[]}
        usernames={[]}
        threads={[]}
      />,
    );

    expect(screen.getByTestId("command-empty")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /See all results/i }),
    ).not.toBeInTheDocument();
  });

  it("renders people, username, and thread sections with fallbacks and wires all navigation callbacks", () => {
    render(<SearchAutocompleteDropdown {...defaultProps} />);

    // People
    const peopleHeader = screen.getByText("People").parentElement!;
    fireEvent.click(
      within(peopleHeader).getByRole("button", { name: "See all" }),
    );
    expect(onNavigateToSearchMock).toHaveBeenNthCalledWith(1, "people");

    const aliceAvatar = screen.getByAltText("Alice's profile picture");
    expect(aliceAvatar).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );
    expect(aliceAvatar).toHaveAttribute("width", "36");
    expect(aliceAvatar).toHaveAttribute("height", "36");

    const alanAvatar = screen.getByAltText("Alan's profile picture");
    expect(alanAvatar).toHaveAttribute("src", "/assets/profile.svg");

    const aliceItem = screen.getByRole("option", { name: /Alice/ });
    expect(aliceItem).toHaveAttribute("data-value", "person-alice");
    fireEvent.click(aliceItem);
    expect(onNavigateToProfileMock).toHaveBeenNthCalledWith(1, "alice");

    // Username
    const usernameHeader = screen.getByText("Username").parentElement!;
    fireEvent.click(
      within(usernameHeader).getByRole("button", { name: "See all" }),
    );
    expect(onNavigateToSearchMock).toHaveBeenNthCalledWith(2, "usernames");

    const usernameItem = screen.getByRole("option", { name: "@alex_dev" });
    expect(usernameItem).toHaveAttribute("data-value", "username-alex_dev");
    fireEvent.click(usernameItem);
    expect(onNavigateToProfileMock).toHaveBeenNthCalledWith(2, "alex_dev");

    // Threads
    const threadsHeader = screen.getByText("Threads").parentElement!;
    fireEvent.click(
      within(threadsHeader).getByRole("button", { name: "See all" }),
    );
    expect(onNavigateToSearchMock).toHaveBeenNthCalledWith(3, "threads");

    const bobAvatar = screen.getByAltText("Bob's profile picture");
    expect(bobAvatar).toHaveAttribute("src", "https://img.clerk.com/bob.png");
    expect(bobAvatar).toHaveAttribute("width", "32");
    expect(bobAvatar).toHaveAttribute("height", "32");

    const bobThread = screen.getByRole("option", {
      name: /Next\.js App Router notes/,
    });
    expect(bobThread).toHaveAttribute("data-value", "thread-th_1");
    expect(bobThread).toHaveTextContent("@bob");
    fireEvent.click(bobThread);
    expect(onNavigateToThreadMock).toHaveBeenNthCalledWith(1, "bob", "th_1");

    const deletedAvatar = screen.getByAltText("Deleted user's profile picture");
    expect(deletedAvatar).toHaveAttribute("src", "/assets/profile.svg");

    const deletedThread = screen.getByRole("option", {
      name: /Orphaned thread content/,
    });
    expect(deletedThread).toHaveAttribute("data-value", "thread-th_2");
    expect(deletedThread).toHaveTextContent("Deleted user");
    fireEvent.click(deletedThread);
    expect(onNavigateToThreadMock).toHaveBeenNthCalledWith(
      2,
      undefined,
      "th_2",
    );

    // Footer button
    fireEvent.click(
      screen.getByRole("button", { name: 'See all results for "al"' }),
    );
    expect(onNavigateToSearchMock).toHaveBeenNthCalledWith(4);
  });

  it("falls back to the default avatar for threads whose author has no image", () => {
    render(
      <SearchAutocompleteDropdown
        {...defaultProps}
        people={[]}
        usernames={[]}
        threads={[
          {
            type: "threads",
            publicId: "th_3",
            text: "No avatar thread",
            createdAt: "2026-12-20T12:00:00.000Z",
            author: { name: "Carol", username: "carol", image: "" },
          },
        ]}
      />,
    );

    expect(screen.queryByText("People")).not.toBeInTheDocument();
    expect(screen.queryByText("Username")).not.toBeInTheDocument();
    expect(screen.getByText("Threads")).toBeInTheDocument();

    const carolAvatar = screen.getByAltText("Carol's profile picture");
    expect(carolAvatar).toHaveAttribute("src", "/assets/profile.svg");
    expect(screen.getByText("@carol")).toBeInTheDocument();
    expect(screen.getByText("No avatar thread")).toBeInTheDocument();
  });
});
