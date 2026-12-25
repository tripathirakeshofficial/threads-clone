import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const getUserByClerkIdMock = vi.fn();
const getUnreadActivityCountMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: (...args: unknown[]) => getUserByClerkIdMock(...args),
}));

vi.mock("@/database/actions/activity.actions", () => ({
  getUnreadActivityCount: (...args: unknown[]) =>
    getUnreadActivityCountMock(...args),
}));

vi.mock("@/components/shared/Topbar", () => ({
  default: () => <header data-testid="topbar" />,
}));

vi.mock("@/components/shared/LeftSidebar", () => ({
  default: ({
    profileUrl,
    unreadActivityCount,
  }: {
    profileUrl?: string;
    unreadActivityCount?: number;
  }) => (
    <aside
      data-testid="left-sidebar"
      data-profile-url={profileUrl}
      data-unread-count={unreadActivityCount}
    />
  ),
}));

vi.mock("@/components/shared/RightSidebar", () => ({
  default: ({ currentUserId }: { currentUserId?: string }) => (
    <aside data-testid="right-sidebar" data-current-user-id={currentUserId} />
  ),
}));

vi.mock("@/components/shared/Bottombar", () => ({
  default: ({
    profileUrl,
    unreadActivityCount,
  }: {
    profileUrl?: string;
    unreadActivityCount?: number;
  }) => (
    <nav
      data-testid="bottombar"
      data-profile-url={profileUrl}
      data-unread-count={unreadActivityCount}
    />
  ),
}));

import PublicLayout from "@/app/(public)/layout";

describe("app/(public)/layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUnreadActivityCountMock.mockResolvedValue(0);
  });

  it("omits authenticated navigation bars when signed out", async () => {
    authMock.mockResolvedValue({ userId: null });

    const ui = await PublicLayout({
      children: (<div data-testid="public-content">Profile</div>) as ReactNode,
    });

    render(ui);

    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    expect(getUnreadActivityCountMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("topbar")).toBeInTheDocument();
    expect(screen.queryByTestId("right-sidebar")).not.toBeInTheDocument();
    expect(screen.getByTestId("public-content")).toHaveTextContent("Profile");
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("bottombar")).not.toBeInTheDocument();
  });

  it("omits authenticated navigation bars when Clerk user has no database profile", async () => {
    authMock.mockResolvedValue({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValue(null);

    const ui = await PublicLayout({
      children: (<div data-testid="public-content">Profile</div>) as ReactNode,
    });

    render(ui);

    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_1");
    expect(getUnreadActivityCountMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("topbar")).toBeInTheDocument();
    expect(screen.queryByTestId("right-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("bottombar")).not.toBeInTheDocument();
  });

  it("renders LeftSidebar, RightSidebar, and Bottombar with user data and unread count", async () => {
    authMock.mockResolvedValue({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValue({
      _id: "user_1",
      username: "rakesh",
    });
    getUnreadActivityCountMock.mockResolvedValue(4);

    const ui = await PublicLayout({
      children: (<div data-testid="public-content">Profile</div>) as ReactNode,
    });

    render(ui);

    expect(getUnreadActivityCountMock).toHaveBeenCalledWith("user_1");
    expect(screen.getByTestId("left-sidebar")).toHaveAttribute(
      "data-profile-url",
      "/@rakesh",
    );
    expect(screen.getByTestId("left-sidebar")).toHaveAttribute(
      "data-unread-count",
      "4",
    );
    expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
      "data-current-user-id",
      "user_1",
    );
    expect(screen.getByTestId("bottombar")).toHaveAttribute(
      "data-profile-url",
      "/@rakesh",
    );
    expect(screen.getByTestId("bottombar")).toHaveAttribute(
      "data-unread-count",
      "4",
    );
  });
});
