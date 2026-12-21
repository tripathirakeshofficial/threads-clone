import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  useCommunityDiscoveryMock,
  handleSearchChangeMock,
  handleTabChangeMock,
  handlePageChangeMock,
  handleRetryMock,
} = vi.hoisted(() => ({
  useCommunityDiscoveryMock: vi.fn(),
  handleSearchChangeMock: vi.fn(),
  handleTabChangeMock: vi.fn(),
  handlePageChangeMock: vi.fn(),
  handleRetryMock: vi.fn(),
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

vi.mock("@/components/communities/CommunityCard", () => ({
  default: ({
    community,
  }: {
    community: { publicId: string; name: string };
  }) => (
    <article data-testid="community-card" data-public-id={community.publicId}>
      {community.name}
    </article>
  ),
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
      <input
        aria-label="Search communities"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button type="button" onClick={onSubmit}>
        Submit Search
      </button>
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
      <button type="button" onClick={() => onPageChange(currentPage + 1)}>
        Next Page
      </button>
    </div>
  ),
}));

vi.mock("@/hooks/useCommunityDiscovery", () => ({
  MIN_SEARCH_LENGTH: 2,
  MAX_SEARCH_LENGTH: 50,
  useCommunityDiscovery: useCommunityDiscoveryMock,
}));

import CommunityHub from "@/components/communities/CommunityHub";

describe("components/communities/CommunityHub", () => {
  const sampleCommunities = [
    { publicId: "comm_1", name: "Next.js Builders" },
    { publicId: "comm_2", name: "TypeScript Guild" },
  ];

  const defaultHookReturn = {
    activeTab: "explore" as const,
    searchTerm: "",
    isSearching: false,
    communityData: {
      communities: sampleCommunities,
      total: 2,
      page: 1,
      totalPages: 3,
    },
    isLoading: false,
    error: "",
    handleSearchChange: handleSearchChangeMock,
    handleTabChange: handleTabChangeMock,
    handlePageChange: handlePageChangeMock,
    handleRetry: handleRetryMock,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useCommunityDiscoveryMock.mockReturnValue(defaultHookReturn);
  });

  it("renders header, create link, search input, tabs, community cards, pagination, and plural count", () => {
    render(<CommunityHub />);

    expect(useCommunityDiscoveryMock).toHaveBeenCalledWith("explore");

    expect(
      screen.getByRole("heading", { level: 1, name: "Communities" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Discover spaces and connect with people who share your interests.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create Community" }),
    ).toHaveAttribute("href", "/communities/create");

    const searchInput = screen.getByTestId("search-input");
    expect(searchInput).toHaveAttribute("data-min-length", "2");
    expect(searchInput).toHaveAttribute("data-max-length", "50");

    expect(
      screen.getByRole("tablist", { name: "Community categories" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Joined" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    expect(screen.getByRole("tab", { name: "Suggested" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    expect(screen.getByRole("tab", { name: "Explore" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    const cards = screen.getAllByTestId("community-card");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("Next.js Builders");
    expect(cards[1]).toHaveTextContent("TypeScript Guild");

    const pagination = screen.getByTestId("search-pagination");
    expect(pagination).toHaveAttribute("data-current-page", "1");
    expect(pagination).toHaveAttribute("data-total-pages", "3");
    expect(pagination).toHaveAttribute("data-loading", "false");

    expect(screen.getByText("2 Communities found")).toBeInTheDocument();
  });

  it("passes custom initialTab and forwards search, tab, and pagination interactions", () => {
    useCommunityDiscoveryMock.mockReturnValue({
      ...defaultHookReturn,
      activeTab: "joined",
      searchTerm: "next",
    });

    render(<CommunityHub initialTab="joined" />);

    expect(useCommunityDiscoveryMock).toHaveBeenCalledWith("joined");
    expect(screen.getByRole("tab", { name: "Joined" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.change(screen.getByLabelText("Search communities"), {
      target: { value: "react" },
    });
    expect(handleSearchChangeMock).toHaveBeenCalledWith("react");

    fireEvent.click(screen.getByRole("button", { name: "Submit Search" }));
    expect(handlePageChangeMock).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole("tab", { name: "Suggested" }));
    expect(handleTabChangeMock).toHaveBeenCalledWith("suggested");

    fireEvent.click(screen.getByRole("button", { name: "Next Page" }));
    expect(handlePageChangeMock).toHaveBeenCalledWith(2);
  });

  it("uses singular count wording when total is 1", () => {
    useCommunityDiscoveryMock.mockReturnValue({
      ...defaultHookReturn,
      communityData: {
        communities: [sampleCommunities[0]],
        total: 1,
        page: 1,
        totalPages: 1,
      },
    });

    render(<CommunityHub />);

    expect(screen.getByText("1 Community found")).toBeInTheDocument();
  });

  it("shows loading state and marks the live region as busy", () => {
    useCommunityDiscoveryMock.mockReturnValue({
      ...defaultHookReturn,
      isLoading: true,
    });

    render(<CommunityHub />);

    const loadingMessage = screen.getByText("Loading Communities...");
    expect(loadingMessage).toBeInTheDocument();
    expect(loadingMessage.closest("[aria-live='polite']")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(screen.queryByTestId("community-card")).not.toBeInTheDocument();
  });

  it("shows error alert and triggers retry when Try again is clicked", () => {
    useCommunityDiscoveryMock.mockReturnValue({
      ...defaultHookReturn,
      error: "Failed to load Communities.",
    });

    render(<CommunityHub />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to load Communities.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(handleRetryMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("community-card")).not.toBeInTheDocument();
  });

  it("renders search empty state when searching returns no results", () => {
    useCommunityDiscoveryMock.mockReturnValue({
      ...defaultHookReturn,
      isSearching: true,
      communityData: {
        communities: [],
        total: 0,
        page: 1,
        totalPages: 0,
      },
    });

    render(<CommunityHub />);

    expect(screen.getByText("No Communities found.")).toBeInTheDocument();
    expect(
      screen.getByText("Try a different search term."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/found$/)).not.toBeInTheDocument();
  });

  it("renders tab-specific empty states when not searching", () => {
    useCommunityDiscoveryMock.mockReturnValueOnce({
      ...defaultHookReturn,
      activeTab: "joined",
      communityData: { communities: [], total: 0, page: 1, totalPages: 0 },
    });

    const { rerender } = render(<CommunityHub initialTab="joined" />);
    expect(
      screen.getByText("You haven't joined any Communities yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Explore Communities and find a space that interests you.",
      ),
    ).toBeInTheDocument();

    useCommunityDiscoveryMock.mockReturnValueOnce({
      ...defaultHookReturn,
      activeTab: "suggested",
      communityData: { communities: [], total: 0, page: 1, totalPages: 0 },
    });

    rerender(<CommunityHub initialTab="suggested" />);
    expect(
      screen.getByText("No suggested Communities available."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Check back later for more Communities."),
    ).toBeInTheDocument();

    useCommunityDiscoveryMock.mockReturnValueOnce({
      ...defaultHookReturn,
      activeTab: "explore",
      communityData: { communities: [], total: 0, page: 1, totalPages: 0 },
    });

    rerender(<CommunityHub initialTab="explore" />);
    expect(
      screen.getByText("No Communities available yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Check back later for more Communities."),
    ).toBeInTheDocument();
  });

  it("renders nothing inside the live region when communityData is null", () => {
    useCommunityDiscoveryMock.mockReturnValue({
      ...defaultHookReturn,
      communityData: null,
    });

    const { container } = render(<CommunityHub />);
    const liveRegion = container.querySelector("[aria-live='polite']");

    expect(liveRegion).toHaveAttribute("aria-busy", "false");
    expect(liveRegion).toBeEmptyDOMElement();
  });
});
