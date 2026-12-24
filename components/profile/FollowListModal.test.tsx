import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshMock, respondToFollowRequestActionMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  respondToFollowRequestActionMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <img alt={alt} src={src} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    onClick,
  }: {
    href: string;
    children: React.ReactNode;
    onClick?: () => void;
  }) => (
    <a href={href} onClick={onClick}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/actions/follow.actions", () => ({
  respondToFollowRequestAction: respondToFollowRequestActionMock,
}));

import FollowListModal from "@/components/profile/FollowListModal";

const alice = {
  _id: "u1",
  username: "alice",
  name: "Alice Doe",
  image: "https://img/alice.png",
  isPrivate: false,
};

const bob = {
  _id: "u2",
  username: "bob",
  name: "Bob Smith",
  image: "",
  isPrivate: true,
};

describe("components/profile/FollowListModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders non-clickable counts when canViewLists is false", () => {
    render(
      <FollowListModal
        followersCount={1}
        followingCount={2}
        pendingRequestsCount={0}
        followers={[alice]}
        following={[bob]}
        pendingRequests={[]}
        isOwner={false}
        canViewLists={false}
      />,
    );

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText(/follower$/i)).toBeInTheDocument();
    expect(screen.getByText(/following$/i)).toBeInTheDocument();
  });

  it("opens followers and following tabs, switches tabs, and closes via link, close button, backdrop, and Escape", () => {
    render(
      <FollowListModal
        followersCount={1}
        followingCount={1}
        pendingRequestsCount={0}
        followers={[alice]}
        following={[bob]}
        pendingRequests={[]}
        isOwner={false}
        canViewLists={true}
      />,
    );

    // Open directly on Following
    fireEvent.click(screen.getByRole("button", { name: /1 following/i }));
    expect(screen.getByText("Bob Smith")).toBeInTheDocument();
    expect(screen.getByText("B")).toBeInTheDocument();

    // Switch back to Followers tab
    fireEvent.click(screen.getByRole("button", { name: "Followers (1)" }));
    expect(screen.getByText("Alice Doe")).toBeInTheDocument();
    expect(screen.getByAltText("Alice Doe")).toHaveAttribute(
      "src",
      "https://img/alice.png",
    );

    // Clicking profile link closes modal
    fireEvent.click(screen.getByRole("link", { name: /Alice Doe/i }));
    expect(
      screen.queryByRole("dialog", { name: "Follow lists" }),
    ).not.toBeInTheDocument();

    // Close via X button
    fireEvent.click(screen.getByRole("button", { name: /1 follower/i }));
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(
      screen.queryByRole("dialog", { name: "Follow lists" }),
    ).not.toBeInTheDocument();

    // Close via backdrop click
    fireEvent.click(screen.getByRole("button", { name: /1 follower/i }));
    fireEvent.click(screen.getByRole("dialog", { name: "Follow lists" }));
    expect(
      screen.queryByRole("dialog", { name: "Follow lists" }),
    ).not.toBeInTheDocument();

    // Close via Escape
    fireEvent.click(screen.getByRole("button", { name: /1 follower/i }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Follow lists" }),
    ).not.toBeInTheDocument();
  });

  it("renders empty states and handles approving, declining, and errors on pending requests", async () => {
    respondToFollowRequestActionMock
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({ success: true, message: "Approved." })
      .mockResolvedValueOnce({ success: true, message: "Declined." });

    render(
      <FollowListModal
        followersCount={0}
        followingCount={0}
        pendingRequestsCount={2}
        followers={[]}
        following={[]}
        pendingRequests={[alice, bob]}
        isOwner={true}
        canViewLists={true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /0 followers/i }));
    expect(screen.getByText("No followers yet.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Following (0)" }));
    expect(screen.getByText("Not following anyone yet.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Requests (2)" }));

    const confirmButtons = screen.getAllByRole("button", { name: "Confirm" });
    fireEvent.click(confirmButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText("Unable to update follow request. Try again."),
      ).toBeInTheDocument();
    });

    fireEvent.click(confirmButtons[0]);

    await waitFor(() => {
      expect(respondToFollowRequestActionMock).toHaveBeenCalledWith(
        "u1",
        "approve",
      );
      expect(screen.queryByText("Alice Doe")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Decline" }));

    await waitFor(() => {
      expect(respondToFollowRequestActionMock).toHaveBeenCalledWith(
        "u2",
        "decline",
      );
      expect(
        screen.getByText("No pending follow requests."),
      ).toBeInTheDocument();
    });

    expect(refreshMock).toHaveBeenCalledTimes(2);
  });
});
