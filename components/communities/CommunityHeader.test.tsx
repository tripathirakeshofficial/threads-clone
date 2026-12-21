import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  useCommunityMembershipMock,
  loadMembershipMock,
  handleJoinMock,
  handleLeaveMock,
  dynamicState,
} = vi.hoisted(() => ({
  useCommunityMembershipMock: vi.fn(),
  loadMembershipMock: vi.fn(),
  handleJoinMock: vi.fn(),
  handleLeaveMock: vi.fn(),
  dynamicState: {
    loader: undefined as (() => Promise<{ default: unknown }>) | undefined,
    options: undefined as { ssr?: boolean } | undefined,
  },
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    fill: _fill,
    priority: _priority,
    ...props
  }: {
    src: string;
    alt: string;
    fill?: boolean;
    priority?: boolean;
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

vi.mock("@/components/communities/LeaveCommunityDialog", () => ({
  default: () => null,
}));

vi.mock("next/dynamic", () => ({
  default: (
    loader: () => Promise<{ default: unknown }>,
    options?: { ssr?: boolean },
  ) => {
    dynamicState.loader = loader;
    dynamicState.options = options;

    const MockLeaveCommunityDialog = ({
      communityName,
      open,
      isLeaving,
      onOpenChange,
      onConfirmLeave,
    }: {
      communityName: string;
      open: boolean;
      isLeaving: boolean;
      onOpenChange: (open: boolean) => void;
      onConfirmLeave: () => void;
    }) =>
      open ? (
        <div data-testid="leave-dialog" data-community-name={communityName}>
          <button
            type="button"
            disabled={isLeaving}
            onClick={() => onOpenChange(false)}
          >
            Cancel Leave
          </button>
          <button type="button" disabled={isLeaving} onClick={onConfirmLeave}>
            Confirm Leave
          </button>
        </div>
      ) : null;

    return MockLeaveCommunityDialog;
  },
}));

vi.mock("@/hooks/useCommunityMembership", () => ({
  useCommunityMembership: useCommunityMembershipMock,
}));

import CommunityHeader from "@/components/communities/CommunityHeader";

describe("components/communities/CommunityHeader", () => {
  const baseCommunity = {
    publicId: "comm_123",
    name: "Next.js Builders",
    description: "App Router discussions and architecture reviews.",
    image: "https://cdn.example.com/banner.png",
    visibility: "public" as const,
    memberCount: 120000,
    ownerId: {
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
  };

  const defaultHookReturn = {
    membershipStatus: "none",
    membershipRole: null,
    memberCount: 120000,
    isLoading: false,
    isJoining: false,
    isLeaving: false,
    membershipError: false,
    loadMembership: loadMembershipMock,
    handleJoin: handleJoinMock,
    handleLeave: handleLeaveMock,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useCommunityMembershipMock.mockReturnValue(defaultHookReturn);
  });

  it("configures LeaveCommunityDialog dynamic import with ssr disabled", async () => {
    expect(dynamicState.options).toEqual({ ssr: false });
    expect(dynamicState.loader).toBeTypeOf("function");

    const loadedModule = await dynamicState.loader?.();
    expect(loadedModule?.default).toBeDefined();
  });

  it("renders banner, metadata, owner details, and active join button for a public community", () => {
    render(<CommunityHeader community={baseCommunity} />);

    expect(useCommunityMembershipMock).toHaveBeenCalledWith("comm_123", 120000);

    expect(screen.getByAltText("Next.js Builders banner")).toHaveAttribute(
      "src",
      "https://cdn.example.com/banner.png",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Next.js Builders" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Public")).toBeInTheDocument();
    expect(
      screen.getByText("App Router discussions and architecture reviews."),
    ).toBeInTheDocument();
    expect(screen.getByText("1,20,000 members")).toBeInTheDocument();
    expect(screen.getByText("Open to everyone")).toBeInTheDocument();

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("@alice")).toBeInTheDocument();
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );

    const joinButton = screen.getByRole("button", { name: "Join Community" });
    expect(joinButton).toBeEnabled();
    fireEvent.click(joinButton);
    expect(handleJoinMock).toHaveBeenCalledTimes(1);

    expect(
      screen.queryByRole("link", { name: "Manage Requests" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Edit Community" }),
    ).not.toBeInTheDocument();
  });

  it("renders private copy, singular member count, and fallbacks when optional fields are missing", () => {
    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      memberCount: 1,
    });

    render(
      <CommunityHeader
        community={{
          ...baseCommunity,
          image: "",
          description: "",
          visibility: "private",
          memberCount: 1,
          ownerId: null,
        }}
      />,
    );

    expect(
      screen.queryByAltText("Next.js Builders banner"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Private")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.getByText("Membership by approval")).toBeInTheDocument();
    expect(screen.getByText("C")).toBeInTheDocument();
    expect(screen.getByText("Community owner")).toBeInTheDocument();
    expect(screen.queryByText(/^@/)).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Request to Join" }),
    ).toBeEnabled();
  });

  it("renders the owner's uppercase initial when owner image is absent", () => {
    render(
      <CommunityHeader
        community={{
          ...baseCommunity,
          ownerId: { name: "bob", username: "bob" },
        }}
      />,
    );

    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.getByText("bob")).toBeInTheDocument();
    expect(screen.getByText("@bob")).toBeInTheDocument();
  });

  it("shows loading state and hides management links while checking membership", () => {
    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      membershipStatus: "owner",
      isLoading: true,
    });

    render(<CommunityHeader community={baseCommunity} />);

    expect(
      screen.getByRole("button", { name: "Checking membership..." }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("link", { name: "Manage Requests" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Edit Community" }),
    ).not.toBeInTheDocument();
  });

  it("shows error state with a retry button that calls loadMembership", () => {
    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      membershipStatus: "owner",
      membershipError: true,
    });

    render(<CommunityHeader community={baseCommunity} />);

    expect(
      screen.getByRole("button", { name: "Unable to load membership" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("link", { name: "Edit Community" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(loadMembershipMock).toHaveBeenCalledTimes(1);
  });

  it("disables the button and shows pending text while joining, pending, or banned", () => {
    useCommunityMembershipMock.mockReturnValueOnce({
      ...defaultHookReturn,
      isJoining: true,
    });

    const { rerender } = render(<CommunityHeader community={baseCommunity} />);

    const joiningButton = screen.getByRole("button", {
      name: "Join Community",
    });
    expect(joiningButton).toBeDisabled();
    expect(joiningButton).toHaveTextContent("Please wait...");

    useCommunityMembershipMock.mockReturnValueOnce({
      ...defaultHookReturn,
      membershipStatus: "pending",
    });
    rerender(<CommunityHeader community={baseCommunity} />);
    expect(
      screen.getByRole("button", { name: "Request pending" }),
    ).toBeDisabled();

    useCommunityMembershipMock.mockReturnValueOnce({
      ...defaultHookReturn,
      membershipStatus: "banned",
    });
    rerender(<CommunityHeader community={baseCommunity} />);
    expect(screen.getByRole("button", { name: "Restricted" })).toBeDisabled();
  });

  it("renders management links and disabled Owner button for the owner", () => {
    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      membershipStatus: "owner",
    });

    render(<CommunityHeader community={baseCommunity} />);

    expect(
      screen.getByRole("link", { name: "Manage Requests" }),
    ).toHaveAttribute("href", "/communities/comm_123/requests");
    expect(
      screen.getByRole("link", { name: "Edit Community" }),
    ).toHaveAttribute("href", "/communities/comm_123/edit");
    expect(screen.getByRole("button", { name: "Owner" })).toBeDisabled();
  });

  it("renders management links and Leave Community for an active admin", () => {
    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      membershipStatus: "active",
      membershipRole: "admin",
    });

    render(<CommunityHeader community={baseCommunity} />);

    expect(
      screen.getByRole("link", { name: "Manage Requests" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Edit Community" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Leave Community" }),
    ).toBeEnabled();
  });

  it("opens LeaveCommunityDialog for an active member and closes it only when leave succeeds", async () => {
    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      membershipStatus: "active",
      membershipRole: "member",
    });

    render(<CommunityHeader community={baseCommunity} />);

    expect(
      screen.queryByRole("link", { name: "Manage Requests" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Edit Community" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Leave Community" }));
    expect(screen.getByTestId("leave-dialog")).toHaveAttribute(
      "data-community-name",
      "Next.js Builders",
    );

    // Failed leave keeps dialog open
    handleLeaveMock.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Confirm Leave" }));
    await waitFor(() => {
      expect(handleLeaveMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId("leave-dialog")).toBeInTheDocument();

    // Successful leave closes dialog
    handleLeaveMock.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole("button", { name: "Confirm Leave" }));
    await waitFor(() => {
      expect(screen.queryByTestId("leave-dialog")).not.toBeInTheDocument();
    });
    expect(handleLeaveMock).toHaveBeenCalledTimes(2);
  });

  it("closes LeaveCommunityDialog on cancel and disables Leave Community while leaving", () => {
    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      membershipStatus: "active",
      membershipRole: "member",
      isLeaving: false,
    });

    const { rerender } = render(<CommunityHeader community={baseCommunity} />);

    fireEvent.click(screen.getByRole("button", { name: "Leave Community" }));
    expect(screen.getByTestId("leave-dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel Leave" }));
    expect(screen.queryByTestId("leave-dialog")).not.toBeInTheDocument();

    useCommunityMembershipMock.mockReturnValue({
      ...defaultHookReturn,
      membershipStatus: "active",
      membershipRole: "member",
      isLeaving: true,
    });
    rerender(<CommunityHeader community={baseCommunity} />);

    expect(
      screen.getByRole("button", { name: "Leave Community" }),
    ).toBeDisabled();
  });
});
