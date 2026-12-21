import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  useSearchResultsMock,
  handleSearchChangeMock,
  handleSearchSubmitMock,
  handleTabChangeMock,
  handlePageChangeMock,
} = vi.hoisted(() => ({
  useSearchResultsMock: vi.fn(),
  handleSearchChangeMock: vi.fn(),
  handleSearchSubmitMock: vi.fn(),
  handleTabChangeMock: vi.fn(),
  handlePageChangeMock: vi.fn(),
}));

vi.mock("@/hooks/useSearchResults", () => ({
  MIN_SEARCH_LENGTH: 2,
  MAX_SEARCH_LENGTH: 100,
  useSearchResults: useSearchResultsMock,
}));

vi.mock("@/components/search/SearchInput", () => ({
  default: ({
    value,
    minLength,
    maxLength,
    onChange,
    onSubmit,
  }: {
    value: string;
    minLength: number;
    maxLength: number;
    onChange: (value: string) => void;
    onSubmit: () => void;
  }) => (
    <div
      data-testid="search-input"
      data-value={value}
      data-min-length={String(minLength)}
      data-max-length={String(maxLength)}
    >
      <button type="button" onClick={() => onChange("next")}>
        Change Query
      </button>
      <button type="button" onClick={onSubmit}>
        Submit Query
      </button>
    </div>
  ),
}));

vi.mock("@/components/search/SearchTabs", () => ({
  default: ({
    activeTab,
    canSearch,
    counts,
    onTabChange,
  }: {
    activeTab: SearchTab;
    canSearch: boolean;
    counts: SearchResponse["counts"] | null;
    onTabChange: (tab: SearchTab) => void;
  }) => (
    <div
      data-testid="search-tabs"
      data-active-tab={activeTab}
      data-can-search={String(canSearch)}
      data-counts={counts ? JSON.stringify(counts) : "null"}
    >
      <button type="button" onClick={() => onTabChange("threads")}>
        Switch to Threads
      </button>
    </div>
  ),
}));

vi.mock("@/components/search/SearchResultItem", () => ({
  default: ({
    result,
    activeTab,
  }: {
    result: SearchResult;
    activeTab: SearchTab;
  }) => (
    <div
      data-testid="search-result-item"
      data-type={result.type}
      data-id={result.type === "threads" ? result.publicId : result.username}
      data-active-tab={activeTab}
    >
      {result.type === "threads" ? result.text : `@${result.username}`}
    </div>
  ),
}));

vi.mock("@/components/search/SearchPagination", () => ({
  default: ({
    currentPage,
    totalPages,
    isLoading,
    onPageChange,
  }: {
    currentPage: number;
    totalPages: number;
    isLoading: boolean;
    onPageChange: (page: number) => void;
  }) => (
    <div
      data-testid="search-pagination"
      data-current-page={String(currentPage)}
      data-total-pages={String(totalPages)}
      data-loading={String(isLoading)}
    >
      <button type="button" onClick={() => onPageChange(3)}>
        Go to Page 3
      </button>
    </div>
  ),
}));

import SearchResults from "@/components/search/SearchResults";
import type {
  SearchResponse,
  SearchResult,
  SearchTab,
} from "@/lib/validations/search";

describe("components/search/SearchResults", () => {
  const sampleResults: SearchResult[] = [
    {
      type: "people",
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
    {
      type: "usernames",
      name: "Alice",
      username: "alice",
      image: "",
    },
    {
      type: "threads",
      publicId: "th_1",
      text: "Searchable thread",
      createdAt: "2026-12-20T10:00:00.000Z",
      author: {
        name: "Bob",
        username: "bob",
        image: "https://img.clerk.com/bob.png",
      },
    },
  ];

  const sampleResponse: SearchResponse = {
    tab: "top",
    results: sampleResults,
    total: 3,
    page: 2,
    limit: 10,
    totalPages: 4,
    counts: {
      people: 1,
      usernames: 1,
      threads: 1,
    },
  };

  const buildHookState = (overrides = {}) => ({
    searchTerm: "",
    activeTab: "top" as SearchTab,
    canSearch: false,
    searchResults: null as SearchResponse | null,
    isLoading: false,
    error: "",
    handleSearchChange: handleSearchChangeMock,
    handleSearchSubmit: handleSearchSubmitMock,
    handleTabChange: handleTabChangeMock,
    handlePageChange: handlePageChangeMock,
    ...overrides,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    useSearchResultsMock.mockReturnValue(buildHookState());
  });

  it("initializes the hook with defaults and shows the idle prompt when canSearch is false", () => {
    const { container } = render(<SearchResults />);

    expect(useSearchResultsMock).toHaveBeenCalledWith({
      initialQuery: "",
      initialTab: "top",
      initialPage: 1,
    });

    const input = screen.getByTestId("search-input");
    expect(input).toHaveAttribute("data-value", "");
    expect(input).toHaveAttribute("data-min-length", "2");
    expect(input).toHaveAttribute("data-max-length", "100");

    const tabs = screen.getByTestId("search-tabs");
    expect(tabs).toHaveAttribute("data-active-tab", "top");
    expect(tabs).toHaveAttribute("data-can-search", "false");
    expect(tabs).toHaveAttribute("data-counts", "null");

    expect(
      screen.getByText("Search for people, usernames and threads."),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[aria-live="polite"]'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("search-pagination")).not.toBeInTheDocument();
  });

  it("passes explicit initial props to useSearchResults", () => {
    render(
      <SearchResults
        initialQuery="alice"
        initialTab="threads"
        initialPage={3}
      />,
    );

    expect(useSearchResultsMock).toHaveBeenCalledWith({
      initialQuery: "alice",
      initialTab: "threads",
      initialPage: 3,
    });
  });

  it("shows loading state with aria-busy=true and takes precedence over error and results", () => {
    useSearchResultsMock.mockReturnValue(
      buildHookState({
        searchTerm: "alice",
        canSearch: true,
        isLoading: true,
        error: "Search failed.",
        searchResults: sampleResponse,
      }),
    );

    render(<SearchResults />);

    const loadingText = screen.getByText("Searching...");
    const liveRegion = loadingText.parentElement;
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    expect(liveRegion).toHaveAttribute("aria-busy", "true");

    expect(screen.getByTestId("search-tabs")).toHaveAttribute(
      "data-counts",
      JSON.stringify(sampleResponse.counts),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByTestId("search-result-item")).not.toBeInTheDocument();
    expect(screen.queryByText("No results found.")).not.toBeInTheDocument();
    expect(screen.queryByTestId("search-pagination")).not.toBeInTheDocument();
  });

  it("shows error alert with aria-busy=false and hides results and pagination", () => {
    useSearchResultsMock.mockReturnValue(
      buildHookState({
        searchTerm: "alice",
        canSearch: true,
        error: "Unable to load search results.",
        searchResults: sampleResponse,
      }),
    );

    render(<SearchResults />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Unable to load search results.");
    expect(alert.parentElement).toHaveAttribute("aria-live", "polite");
    expect(alert.parentElement).toHaveAttribute("aria-busy", "false");

    expect(screen.queryByTestId("search-result-item")).not.toBeInTheDocument();
    expect(screen.queryByText("No results found.")).not.toBeInTheDocument();
    expect(screen.queryByTestId("search-pagination")).not.toBeInTheDocument();
  });

  it("renders search result items, counts, pagination, and wires all callbacks", () => {
    useSearchResultsMock.mockReturnValue(
      buildHookState({
        searchTerm: "alice",
        activeTab: "people",
        canSearch: true,
        searchResults: sampleResponse,
      }),
    );

    render(<SearchResults />);

    expect(screen.getByTestId("search-input")).toHaveAttribute(
      "data-value",
      "alice",
    );

    const tabs = screen.getByTestId("search-tabs");
    expect(tabs).toHaveAttribute("data-active-tab", "people");
    expect(tabs).toHaveAttribute("data-can-search", "true");
    expect(tabs).toHaveAttribute(
      "data-counts",
      JSON.stringify(sampleResponse.counts),
    );

    const items = screen.getAllByTestId("search-result-item");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveAttribute("data-type", "people");
    expect(items[0]).toHaveAttribute("data-id", "alice");
    expect(items[0]).toHaveAttribute("data-active-tab", "people");
    expect(items[1]).toHaveAttribute("data-type", "usernames");
    expect(items[1]).toHaveAttribute("data-id", "alice");
    expect(items[1]).toHaveAttribute("data-active-tab", "people");
    expect(items[2]).toHaveAttribute("data-type", "threads");
    expect(items[2]).toHaveAttribute("data-id", "th_1");
    expect(items[2]).toHaveAttribute("data-active-tab", "people");

    const pagination = screen.getByTestId("search-pagination");
    expect(pagination).toHaveAttribute("data-current-page", "2");
    expect(pagination).toHaveAttribute("data-total-pages", "4");
    expect(pagination).toHaveAttribute("data-loading", "false");
    expect(pagination.closest('[aria-live="polite"]')).toHaveAttribute(
      "aria-busy",
      "false",
    );

    fireEvent.click(screen.getByRole("button", { name: "Change Query" }));
    expect(handleSearchChangeMock).toHaveBeenCalledWith("next");

    fireEvent.click(screen.getByRole("button", { name: "Submit Query" }));
    expect(handleSearchSubmitMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Switch to Threads" }));
    expect(handleTabChangeMock).toHaveBeenCalledWith("threads");

    fireEvent.click(screen.getByRole("button", { name: "Go to Page 3" }));
    expect(handlePageChangeMock).toHaveBeenCalledWith(3);
  });

  it("renders the empty state and keeps pagination mounted when results array is empty", () => {
    useSearchResultsMock.mockReturnValue(
      buildHookState({
        searchTerm: "missing",
        canSearch: true,
        searchResults: {
          ...sampleResponse,
          results: [],
          total: 0,
          page: 1,
          totalPages: 0,
          counts: { people: 0, usernames: 0, threads: 0 },
        },
      }),
    );

    render(<SearchResults />);

    expect(screen.getByText("No results found.")).toBeInTheDocument();
    expect(screen.queryByTestId("search-result-item")).not.toBeInTheDocument();

    const pagination = screen.getByTestId("search-pagination");
    expect(pagination).toHaveAttribute("data-current-page", "1");
    expect(pagination).toHaveAttribute("data-total-pages", "0");
    expect(screen.getByTestId("search-tabs")).toHaveAttribute(
      "data-counts",
      JSON.stringify({ people: 0, usernames: 0, threads: 0 }),
    );
  });

  it("renders an empty live region when canSearch is true and searchResults is null", () => {
    useSearchResultsMock.mockReturnValue(
      buildHookState({
        searchTerm: "al",
        canSearch: true,
        searchResults: null,
      }),
    );

    const { container } = render(<SearchResults />);

    const liveRegion = container.querySelector('[aria-live="polite"]');
    expect(liveRegion).toBeInTheDocument();
    expect(liveRegion).toHaveAttribute("aria-busy", "false");
    expect(liveRegion).toBeEmptyDOMElement();

    expect(
      screen.queryByText("Search for people, usernames and threads."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Searching...")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("No results found.")).not.toBeInTheDocument();
    expect(screen.queryByTestId("search-pagination")).not.toBeInTheDocument();
  });
});
