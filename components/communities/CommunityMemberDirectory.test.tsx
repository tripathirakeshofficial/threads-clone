import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  useCommunityMemberDirectoryMock,
  handleSearchChangeMock,
  handlePageChangeMock,
  handleRetryMock,
  handleRoleChangeMock,
} = vi.hoisted(() => ({
  useCommunityMemberDirectoryMock: vi.fn(),
  handleSearchChangeMock: vi.fn(),
  handlePageChangeMock: vi.fn(),
  handleRetryMock: vi.fn(),
  handleRoleChangeMock: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    fill: _fill,
    ...props
  }: {
    src: string;
    alt: string;
    fill?: boolean;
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
        aria-label="Search members"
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

vi.mock("@/hooks/useCommunityMemberDirectory", () => ({
  MIN_SEARCH_LENGTH: 2,
  MAX_SEARCH_LENGTH: 50,
  useCommunityMemberDirectory: useCommunityMemberDirectoryMock,
}));

import CommunityMemberDirectory from "@/components/communities/CommunityMemberDirectory";

describe("components/communities/CommunityMemberDirectory", () => {
  const sampleMembers = [
    {
      userId: "user_1",
      name: "Alice Owner",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
      bio: "Community founder and maintainer.",
      role: "owner" as const,
      joinedAt: null,
    },
    {
      userId: "user_2",
      name: "Bob Admin",
      username: "bob",
      image: "",
      bio: "",
      role: "admin" as const,
      joinedAt: null,
    },
    {
      userId: "user_3",
      name: "Carol Mod",
      username: "carol",
      image: "",
      bio: "Keeping discussions friendly.",
      role: "moderator" as const,
      joinedAt: null,
    },
    {
      userId: "user_4",
      name: "Dan Member",
      username: "dan",
      image: "",
      bio: "",
      role: "member" as const,
      joinedAt: null,
    },
  ];

  const defaultHookReturn = {
    searchTerm: "",
    isSearching: false,
    directoryData: {
      members: sampleMembers,
      total: 4,
      page: 1,
      totalPages: 2,
      canManageRoles: false,
      currentUserId: "user_4",
    },
    isLoading: false,
    error: "",
    updatingUserId: null,
    handleSearchChange: handleSearchChangeMock,
    handlePageChange: handlePageChangeMock,
    handleRetry: handleRetryMock,
    handleRoleChange: handleRoleChangeMock,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useCommunityMemberDirectoryMock.mockReturnValue(defaultHookReturn);
  });

  it("renders heading, search input, all member role badges, links, fallbacks, pagination, and plural count", () => {
    render(<CommunityMemberDirectory publicId="comm_123" />);

    expect(useCommunityMemberDirectoryMock).toHaveBeenCalledWith("comm_123");

    expect(
      screen.getByRole("heading", { level: 2, name: "Community Members" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Discover the people who are part of this Community."),
    ).toBeInTheDocument();

    const searchInput = screen.getByTestId("search-input");
    expect(searchInput).toHaveAttribute("data-min-length", "2");
    expect(searchInput).toHaveAttribute("data-max-length", "50");

    expect(screen.getByRole("link", { name: /Alice Owner/ })).toHaveAttribute(
      "href",
      "/@alice",
    );
    expect(screen.getByRole("link", { name: /Bob Admin/ })).toHaveAttribute(
      "href",
      "/@bob",
    );

    expect(screen.getByAltText("Alice Owner's profile")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );
    expect(screen.getByAltText("Bob Admin's profile")).toHaveAttribute(
      "src",
      "/assets/profile.svg",
    );

    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Moderator")).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();

    expect(screen.getByText("@alice")).toBeInTheDocument();
    expect(
      screen.getByText("Community founder and maintainer."),
    ).toBeInTheDocument();
    expect(screen.getByText("@bob")).toBeInTheDocument();

    const pagination = screen.getByTestId("search-pagination");
    expect(pagination).toHaveAttribute("data-current-page", "1");
    expect(pagination).toHaveAttribute("data-total-pages", "2");
    expect(pagination).toHaveAttribute("data-loading", "false");

    expect(screen.getByText("4 members found")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("renders role selectors for editable members when canManageRoles is true and forwards changes", () => {
    useCommunityMemberDirectoryMock.mockReturnValue({
      ...defaultHookReturn,
      updatingUserId: "user_3",
      directoryData: {
        ...defaultHookReturn.directoryData,
        canManageRoles: true,
        currentUserId: "user_2",
      },
    });

    render(<CommunityMemberDirectory publicId="comm_123" />);

    expect(
      screen.queryByRole("combobox", { name: "Change role for Alice Owner" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Change role for Bob Admin" }),
    ).not.toBeInTheDocument();

    const carolSelect = screen.getByRole("combobox", {
      name: "Change role for Carol Mod",
    });
    expect(carolSelect).toBeDisabled();

    const danSelect = screen.getByRole("combobox", {
      name: "Change role for Dan Member",
    });
    expect(danSelect).toBeEnabled();
    expect(danSelect).toHaveValue("member");

    fireEvent.change(danSelect, { target: { value: "moderator" } });
    expect(handleRoleChangeMock).toHaveBeenCalledWith("user_4", "moderator");
  });

  it("forwards search change, submit, and pagination callbacks", () => {
    useCommunityMemberDirectoryMock.mockReturnValue({
      ...defaultHookReturn,
      searchTerm: "alice",
    });

    render(<CommunityMemberDirectory publicId="comm_123" />);

    fireEvent.change(screen.getByLabelText("Search members"), {
      target: { value: "bob" },
    });
    expect(handleSearchChangeMock).toHaveBeenCalledWith("bob");

    fireEvent.click(screen.getByRole("button", { name: "Submit Search" }));
    expect(handlePageChangeMock).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole("button", { name: "Next Page" }));
    expect(handlePageChangeMock).toHaveBeenCalledWith(2);
  });

  it("uses singular member wording when total is 1", () => {
    useCommunityMemberDirectoryMock.mockReturnValue({
      ...defaultHookReturn,
      directoryData: {
        members: [sampleMembers[0]],
        total: 1,
        page: 1,
        totalPages: 1,
      },
    });

    render(<CommunityMemberDirectory publicId="comm_123" />);

    expect(screen.getByText("1 member found")).toBeInTheDocument();
  });

  it("shows loading state and marks the live region as busy", () => {
    useCommunityMemberDirectoryMock.mockReturnValue({
      ...defaultHookReturn,
      isLoading: true,
    });

    render(<CommunityMemberDirectory publicId="comm_123" />);

    const loadingMessage = screen.getByText("Loading members...");
    expect(loadingMessage).toBeInTheDocument();
    expect(loadingMessage.closest("[aria-live='polite']")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows error alert and triggers handleRetry when Try again is clicked", () => {
    useCommunityMemberDirectoryMock.mockReturnValue({
      ...defaultHookReturn,
      error: "Failed to load members.",
    });

    render(<CommunityMemberDirectory publicId="comm_123" />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to load members.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(handleRetryMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders search and default empty states when members is empty", () => {
    useCommunityMemberDirectoryMock.mockReturnValueOnce({
      ...defaultHookReturn,
      isSearching: true,
      directoryData: { members: [], total: 0, page: 1, totalPages: 0 },
    });

    const { rerender } = render(
      <CommunityMemberDirectory publicId="comm_123" />,
    );
    expect(screen.getByText("No members found.")).toBeInTheDocument();
    expect(
      screen.getByText("Try a different search term."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/found$/)).not.toBeInTheDocument();

    useCommunityMemberDirectoryMock.mockReturnValueOnce({
      ...defaultHookReturn,
      isSearching: false,
      directoryData: { members: [], total: 0, page: 1, totalPages: 0 },
    });

    rerender(<CommunityMemberDirectory publicId="comm_123" />);
    expect(screen.getByText("No members to display.")).toBeInTheDocument();
    expect(
      screen.getByText("Community members will appear here."),
    ).toBeInTheDocument();
  });

  it("renders nothing inside the live region when directoryData is null", () => {
    useCommunityMemberDirectoryMock.mockReturnValue({
      ...defaultHookReturn,
      directoryData: null,
    });

    const { container } = render(
      <CommunityMemberDirectory publicId="comm_123" />,
    );
    const liveRegion = container.querySelector("[aria-live='polite']");

    expect(liveRegion).toHaveAttribute("aria-busy", "false");
    expect(liveRegion).toBeEmptyDOMElement();
  });
});
