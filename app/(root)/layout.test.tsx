import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authProtectMock,
  redirectMock,
  getUserByClerkIdMock,
  getUnreadActivityCountMock,
  getUnreadMessagesCountMock,
  topbarMock,
  leftSidebarMock,
  rightSidebarMock,
  bottombarMock,
} = vi.hoisted(() => ({
  authProtectMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getUnreadActivityCountMock: vi.fn(),
  getUnreadMessagesCountMock: vi.fn(),
  topbarMock: vi.fn(),
  leftSidebarMock: vi.fn(),
  rightSidebarMock: vi.fn(),
  bottombarMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: {
    protect: authProtectMock,
  },
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/activity.actions", () => ({
  getUnreadActivityCount: getUnreadActivityCountMock,
}));

vi.mock("@/database/actions/message.actions", () => ({
  getUnreadMessagesCount: getUnreadMessagesCountMock,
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

import RootGroupLayout from "@/app/(root)/layout";

describe("app/(root)/layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUnreadActivityCountMock.mockResolvedValue(0);
    getUnreadMessagesCountMock.mockResolvedValue(0);
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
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

  it("propagates auth.protect() rejections without querying the database", async () => {
    authProtectMock.mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    await expect(
      RootGroupLayout({ children: <div>Content</div> }),
    ).rejects.toThrow("UNAUTHENTICATED");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    expect(getUnreadActivityCountMock).not.toHaveBeenCalled();
    expect(getUnreadMessagesCountMock).not.toHaveBeenCalled();
  });

  it("redirects authenticated users without a database profile to /onboarding", async () => {
    authProtectMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(
      RootGroupLayout({ children: <div>Content</div> }),
    ).rejects.toThrow("NEXT_REDIRECT:/onboarding");
    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_1");
    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
  });

  it("renders the app shell and passes profileUrl and unread counts to navigation bars", async () => {
    authProtectMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
    });
    getUnreadActivityCountMock.mockResolvedValueOnce(3);
    getUnreadMessagesCountMock.mockResolvedValueOnce(2);

    render(
      await RootGroupLayout({
        children: <div data-testid="child-content">Home feed</div>,
      }),
    );

    expect(getUnreadActivityCountMock).toHaveBeenCalledWith("user_1");
    expect(getUnreadMessagesCountMock).toHaveBeenCalledWith("user_1");
    expect(screen.getByTestId("topbar")).toBeInTheDocument();
    expect(screen.getByTestId("right-sidebar")).toBeInTheDocument();
    expect(screen.getByTestId("left-sidebar")).toHaveAttribute(
      "data-profile-url",
      "/@alice_dev",
    );
    expect(screen.getByTestId("bottombar")).toHaveAttribute(
      "data-profile-url",
      "/@alice_dev",
    );
    expect(screen.getByTestId("child-content")).toHaveTextContent("Home feed");
    expect(leftSidebarMock.mock.calls[0][0]).toEqual({
      profileUrl: "/@alice_dev",
      unreadActivityCount: 3,
      unreadMessagesCount: 2,
    });
    expect(bottombarMock.mock.calls[0][0]).toEqual({
      profileUrl: "/@alice_dev",
      unreadActivityCount: 3,
    });
  });

  it("defaults unreadActivityCount and unreadMessagesCount to 0 when user has no _id", async () => {
    authProtectMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ username: "alice_dev" });

    render(
      await RootGroupLayout({
        children: <div data-testid="child-content">Home feed</div>,
      }),
    );

    expect(getUnreadActivityCountMock).not.toHaveBeenCalled();
    expect(getUnreadMessagesCountMock).not.toHaveBeenCalled();
    expect(leftSidebarMock.mock.calls[0][0]).toEqual({
      profileUrl: "/@alice_dev",
      unreadActivityCount: 0,
      unreadMessagesCount: 0,
    });
  });
});
