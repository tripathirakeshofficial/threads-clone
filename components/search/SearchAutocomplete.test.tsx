import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  useSearchAutocompleteMock,
  retryMock,
  resetMock,
  autoFocusPreventDefaultMock,
  dynamicState,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  useSearchAutocompleteMock: vi.fn(),
  retryMock: vi.fn(),
  resetMock: vi.fn(),
  autoFocusPreventDefaultMock: vi.fn(),
  dynamicState: {
    loader: undefined as (() => Promise<{ default: unknown }>) | undefined,
    options: undefined as
      | { ssr?: boolean; loading?: () => React.ReactNode }
      | undefined,
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}));

vi.mock("@/components/search/SearchAutocompleteDropdown", () => ({
  default: () => null,
}));

vi.mock("next/dynamic", () => ({
  default: (
    loader: () => Promise<{ default: unknown }>,
    options?: { ssr?: boolean; loading?: () => React.ReactNode },
  ) => {
    dynamicState.loader = loader;
    dynamicState.options = options;

    const MockSearchAutocompleteDropdown = ({
      normalizedSearchTerm,
      canSearch,
      isLoading,
      error,
      hasResults,
      people,
      usernames,
      threads,
      onRetry,
      onNavigateToSearch,
      onNavigateToProfile,
      onNavigateToThread,
    }: {
      normalizedSearchTerm: string;
      canSearch: boolean;
      isLoading: boolean;
      error: string | null;
      hasResults: boolean;
      people: unknown[];
      usernames: unknown[];
      threads: unknown[];
      onRetry: () => void;
      onNavigateToSearch: (tab?: "people" | "usernames" | "threads") => void;
      onNavigateToProfile: (username: string) => void;
      onNavigateToThread: (
        username: string | undefined,
        publicId: string,
      ) => void;
    }) => (
      <div
        data-testid="search-dropdown"
        data-normalized-term={normalizedSearchTerm}
        data-can-search={String(canSearch)}
        data-loading={String(isLoading)}
        data-error={error ?? ""}
        data-has-results={String(hasResults)}
        data-people-count={String(people.length)}
        data-usernames-count={String(usernames.length)}
        data-threads-count={String(threads.length)}
      >
        <button type="button" onClick={onRetry}>
          Retry Search
        </button>
        <button type="button" onClick={() => onNavigateToSearch()}>
          View All Results
        </button>
        <button type="button" onClick={() => onNavigateToSearch("people")}>
          View People Results
        </button>
        <button type="button" onClick={() => onNavigateToProfile("alice")}>
          Open Alice Profile
        </button>
        <button
          type="button"
          onClick={() => onNavigateToThread("alice", "th_123")}
        >
          Open Alice Thread
        </button>
        <button
          type="button"
          onClick={() => onNavigateToThread(undefined, "th_456")}
        >
          Open Anonymous Thread
        </button>
      </div>
    );

    return MockSearchAutocompleteDropdown;
  },
}));

vi.mock("@/components/ui/popover", () => ({
  Popover: ({
    open,
    onOpenChange,
    children,
  }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: React.ReactNode;
  }) => (
    <div data-testid="popover" data-open={String(Boolean(open))}>
      <button type="button" onClick={() => onOpenChange?.(true)}>
        Trigger Open
      </button>
      <button type="button" onClick={() => onOpenChange?.(false)}>
        Trigger Close
      </button>
      {children}
    </div>
  ),
  PopoverTrigger: ({
    asChild: _asChild,
    children,
  }: {
    asChild?: boolean;
    children: React.ReactNode;
  }) => <>{children}</>,
  PopoverContent: ({
    align,
    sideOffset,
    onOpenAutoFocus,
    children,
  }: {
    align?: string;
    sideOffset?: number;
    onOpenAutoFocus?: (event: { preventDefault: () => void }) => void;
    children: React.ReactNode;
  }) => (
    <div
      data-testid="popover-content"
      data-align={align}
      data-side-offset={String(sideOffset)}
    >
      <button
        type="button"
        onClick={() =>
          onOpenAutoFocus?.({ preventDefault: autoFocusPreventDefaultMock })
        }
      >
        Trigger AutoFocus
      </button>
      {children}
    </div>
  ),
}));

vi.mock("@/hooks/useSearchAutocomplete", () => ({
  MIN_SEARCH_LENGTH: 2,
  useSearchAutocomplete: useSearchAutocompleteMock,
}));

import SearchAutocomplete from "@/components/search/SearchAutocomplete";

describe("components/search/SearchAutocomplete", () => {
  const buildHookReturn = (searchTerm: string, overrides = {}) => {
    const normalized = searchTerm.trim();
    return {
      normalizedSearchTerm: normalized,
      canSearch: normalized.length >= 2,
      people: [],
      usernames: [],
      threads: [],
      hasResults: false,
      isLoading: false,
      error: null,
      retry: retryMock,
      reset: resetMock,
      ...overrides,
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useSearchAutocompleteMock.mockImplementation((searchTerm: string) =>
      buildHookReturn(searchTerm),
    );
  });

  it("renders search input with initial closed state and calls the autocomplete hook", () => {
    const { container } = render(<SearchAutocomplete />);

    expect(useSearchAutocompleteMock).toHaveBeenCalledWith("");

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });
    expect(input).toHaveValue("");
    expect(input).toHaveAttribute("type", "search");
    expect(input).toHaveAttribute(
      "placeholder",
      "Search users, usernames or threads...",
    );
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(input).toHaveAttribute("aria-expanded", "false");

    const icon = container.querySelector("svg");
    expect(icon).toHaveAttribute("aria-hidden", "true");

    expect(screen.getByTestId("popover")).toHaveAttribute("data-open", "false");
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();
  });

  it("configures the dynamic dropdown with ssr disabled and renders its loading fallback", async () => {
    expect(dynamicState.options?.ssr).toBe(false);
    expect(dynamicState.loader).toBeTypeOf("function");

    const loadedModule = await dynamicState.loader?.();
    expect(loadedModule?.default).toBeDefined();

    render(<>{dynamicState.options?.loading?.()}</>);

    const loadingText = screen.getByText("Searching...");
    expect(loadingText).toBeInTheDocument();
    expect(loadingText).toHaveAttribute("aria-live", "polite");
  });

  it("keeps dropdown closed below MIN_SEARCH_LENGTH and ignores Enter or focus", () => {
    render(<SearchAutocomplete />);

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });

    fireEvent.change(input, { target: { value: " a " } });
    fireEvent.focus(input);

    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();

    const enterEvent = createEvent.keyDown(input, { key: "Enter" });
    fireEvent(input, enterEvent);

    expect(enterEvent.defaultPrevented).toBe(false);
    expect(pushMock).not.toHaveBeenCalled();
    expect(resetMock).not.toHaveBeenCalled();

    // Popover onOpenChange(true) stays closed when canSearch is false
    fireEvent.click(screen.getByRole("button", { name: "Trigger Open" }));
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();
  });

  it("opens dropdown and forwards hook state props when search term is valid", () => {
    useSearchAutocompleteMock.mockImplementation((searchTerm: string) =>
      buildHookReturn(searchTerm, {
        people: [{ id: "u1" }, { id: "u2" }],
        usernames: [{ id: "un1" }],
        threads: [{ id: "t1" }],
        hasResults: true,
        isLoading: true,
        error: "Temporary warning",
      }),
    );

    render(<SearchAutocomplete />);

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });

    fireEvent.change(input, { target: { value: "  alice  " } });

    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("popover")).toHaveAttribute("data-open", "true");

    const dropdown = screen.getByTestId("search-dropdown");
    expect(dropdown).toHaveAttribute("data-normalized-term", "alice");
    expect(dropdown).toHaveAttribute("data-can-search", "true");
    expect(dropdown).toHaveAttribute("data-loading", "true");
    expect(dropdown).toHaveAttribute("data-error", "Temporary warning");
    expect(dropdown).toHaveAttribute("data-has-results", "true");
    expect(dropdown).toHaveAttribute("data-people-count", "2");
    expect(dropdown).toHaveAttribute("data-usernames-count", "1");
    expect(dropdown).toHaveAttribute("data-threads-count", "1");
  });

  it("configures PopoverContent positioning and prevents autofocus stealing", () => {
    render(<SearchAutocomplete />);

    const content = screen.getByTestId("popover-content");
    expect(content).toHaveAttribute("data-align", "start");
    expect(content).toHaveAttribute("data-side-offset", "8");

    fireEvent.click(screen.getByRole("button", { name: "Trigger AutoFocus" }));
    expect(autoFocusPreventDefaultMock).toHaveBeenCalledTimes(1);
  });

  it("closes via onOpenChange and re-opens on focus when canSearch is true", () => {
    render(<SearchAutocomplete />);

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });

    fireEvent.change(input, { target: { value: "react" } });
    expect(screen.getByTestId("search-dropdown")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Trigger Close" }));
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();

    fireEvent.focus(input);
    expect(screen.getByTestId("search-dropdown")).toBeInTheDocument();
  });

  it("navigates to search page on Enter, resets state, and ignores non-Enter keys", () => {
    render(<SearchAutocomplete />);

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });

    fireEvent.change(input, { target: { value: "  next js  " } });

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(pushMock).not.toHaveBeenCalled();

    const enterEvent = createEvent.keyDown(input, { key: "Enter" });
    fireEvent(input, enterEvent);

    expect(enterEvent.defaultPrevented).toBe(true);
    expect(pushMock).toHaveBeenCalledWith("/search?q=next+js");
    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue("");
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();
  });

  it("handles onNavigateToSearch with and without a tab parameter", () => {
    render(<SearchAutocomplete />);

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });

    fireEvent.change(input, { target: { value: "design" } });
    fireEvent.click(screen.getByRole("button", { name: "View All Results" }));

    expect(pushMock).toHaveBeenCalledWith("/search?q=design");
    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue("");
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "alice" } });
    fireEvent.click(
      screen.getByRole("button", { name: "View People Results" }),
    );

    expect(pushMock).toHaveBeenCalledWith("/search?q=alice&tab=people");
    expect(resetMock).toHaveBeenCalledTimes(2);
    expect(input).toHaveValue("");
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();
  });

  it("navigates to profile and thread routes while closing dropdown and preserving search term", () => {
    render(<SearchAutocomplete />);

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });

    fireEvent.change(input, { target: { value: "alice" } });
    fireEvent.click(screen.getByRole("button", { name: "Open Alice Profile" }));
    expect(pushMock).toHaveBeenCalledWith("/@alice");
    expect(input).toHaveValue("alice");
    expect(resetMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();

    fireEvent.focus(input);
    fireEvent.click(screen.getByRole("button", { name: "Open Alice Thread" }));
    expect(pushMock).toHaveBeenCalledWith("/@alice/thread/th_123");
    expect(input).toHaveValue("alice");
    expect(resetMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("search-dropdown")).not.toBeInTheDocument();

    fireEvent.focus(input);
    fireEvent.click(
      screen.getByRole("button", { name: "Open Anonymous Thread" }),
    );
    expect(pushMock).toHaveBeenCalledWith("/thread/th_456");
    expect(input).toHaveValue("alice");
    expect(resetMock).not.toHaveBeenCalled();
  });

  it("forwards retry clicks from the dropdown to the hook retry handler", () => {
    render(<SearchAutocomplete />);

    const input = screen.getByRole("searchbox", {
      name: "Search users, usernames or threads",
    });

    fireEvent.change(input, { target: { value: "alice" } });
    fireEvent.click(screen.getByRole("button", { name: "Retry Search" }));

    expect(retryMock).toHaveBeenCalledTimes(1);
  });
});
