import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  getUserByClerkIdMock,
  topbarMock,
  leftSidebarMock,
  rightSidebarMock,
  bottombarMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  topbarMock: vi.fn(),
  leftSidebarMock: vi.fn(),
  rightSidebarMock: vi.fn(),
  bottombarMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/components/shared/Topbar", () => ({
  default: topbarMock,
}));

vi.mock("@/components/shared/LeftSidebar", () => ({
  default: leftSidebarMock,
}));

vi.mock("@/components/shared/RightSidebar", () => ({
  default: rightSidebarMock,
}));

vi.mock("@/components/shared/Bottombar", () => ({
  default: bottombarMock,
}));

import PublicLayout from "@/app/(public)/layout";

describe("app/(public)/layout", () => {
  beforeEach(() => {
    topbarMock.mockImplementation(() => <header data-testid="topbar" />);
    leftSidebarMock.mockImplementation(
      ({ profileUrl }: { profileUrl: string }) => (
        <aside data-testid="left-sidebar" data-profile-url={profileUrl} />
      ),
    );
    rightSidebarMock.mockImplementation(() => (
      <aside data-testid="right-sidebar" />
    ));
    bottombarMock.mockImplementation(
      ({ profileUrl }: { profileUrl: string }) => (
        <nav data-testid="bottombar" data-profile-url={profileUrl} />
      ),
    );
  });

  it("omits authenticated navigation bars when signed out", async () => {
    authMock.mockResolvedValueOnce({ userId: null });

    render(
      await PublicLayout({
        children: <div data-testid="public-content">Profile</div>,
      }),
    );

    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("topbar")).toBeInTheDocument();
    expect(screen.getByTestId("right-sidebar")).toBeInTheDocument();
    expect(screen.getByTestId("public-content")).toHaveTextContent("Profile");
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("bottombar")).not.toBeInTheDocument();
  });

  it("omits authenticated navigation bars when Clerk user has no database profile", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    render(
      await PublicLayout({
        children: <div data-testid="public-content">Profile</div>,
      }),
    );

    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_1");
    expect(screen.getByTestId("topbar")).toBeInTheDocument();
    expect(screen.getByTestId("right-sidebar")).toBeInTheDocument();
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("bottombar")).not.toBeInTheDocument();
  });

  it("renders LeftSidebar and Bottombar with profileUrl when user is found", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ username: "alice" });

    render(
      await PublicLayout({
        children: <div data-testid="public-content">Profile</div>,
      }),
    );

    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_1");
    expect(screen.getByTestId("left-sidebar")).toHaveAttribute(
      "data-profile-url",
      "/@alice",
    );
    expect(screen.getByTestId("bottombar")).toHaveAttribute(
      "data-profile-url",
      "/@alice",
    );
    expect(leftSidebarMock.mock.calls[0][0]).toEqual({
      profileUrl: "/@alice",
    });
    expect(bottombarMock.mock.calls[0][0]).toEqual({
      profileUrl: "/@alice",
    });
  });
});
