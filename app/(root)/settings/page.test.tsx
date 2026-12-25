import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  redirectMock,
  getUserByClerkIdMock,
  getFollowStateMock,
  getUserInteractionControlsMock,
  settingsSectionTabsMock,
  privacySettingsCardMock,
  appearanceSettingsCardMock,
  interactionControlsCardMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getFollowStateMock: vi.fn(),
  getUserInteractionControlsMock: vi.fn(),
  settingsSectionTabsMock: vi.fn(),
  privacySettingsCardMock: vi.fn(),
  appearanceSettingsCardMock: vi.fn(),
  interactionControlsCardMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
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

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/follow.actions", () => ({
  getFollowState: getFollowStateMock,
}));

vi.mock("@/database/actions/settings.actions", () => ({
  getUserInteractionControls: getUserInteractionControlsMock,
}));

vi.mock("@/components/settings/SettingsSectionTabs", () => ({
  default: settingsSectionTabsMock,
}));

vi.mock("@/components/settings/PrivacySettingsCard", () => ({
  default: privacySettingsCardMock,
}));

vi.mock("@/components/settings/AppearanceSettingsCard", () => ({
  default: appearanceSettingsCardMock,
}));

vi.mock("@/components/settings/InteractionControlsCard", () => ({
  default: interactionControlsCardMock,
}));

import SettingsPage from "@/app/(root)/settings/page";

describe("app/(root)/settings/page", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    settingsSectionTabsMock.mockImplementation(() => (
      <div data-testid="settings-section-tabs" />
    ));
    privacySettingsCardMock.mockImplementation(() => (
      <div data-testid="privacy-settings-card" />
    ));
    appearanceSettingsCardMock.mockImplementation(() => (
      <div data-testid="appearance-settings-card" />
    ));
    interactionControlsCardMock.mockImplementation(() => (
      <div data-testid="interaction-controls-card" />
    ));
  });

  const mockAuthenticatedUser = (isPrivate = false) => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
      isPrivate,
    });
    getFollowStateMock.mockResolvedValueOnce({
      status: "none",
      followersCount: 5,
      followingCount: 3,
      pendingRequestsCount: isPrivate ? 2 : 0,
    });
    getUserInteractionControlsMock.mockResolvedValueOnce({
      allowMentions: "following",
      defaultReplyAudience: "mentioned",
      hideLikeCounts: true,
    });
  };

  it("redirects signed-out users to /sign-in", async () => {
    authMock.mockResolvedValueOnce({ userId: null });

    await expect(
      SettingsPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("NEXT_REDIRECT:/sign-in");
    expect(redirectMock).toHaveBeenCalledWith("/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects users without a database profile to /onboarding", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(
      SettingsPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("NEXT_REDIRECT:/onboarding");
    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
    expect(getFollowStateMock).not.toHaveBeenCalled();
  });

  it("renders settings header, back link, tabs, and privacy/interaction cards by default", async () => {
    mockAuthenticatedUser(true);

    render(await SettingsPage({ searchParams: Promise.resolve({}) }));

    expect(getFollowStateMock).toHaveBeenCalledWith("user_1", "user_1");
    expect(getUserInteractionControlsMock).toHaveBeenCalledWith("user_1");
    expect(
      screen.getByRole("link", { name: /back to profile/i }),
    ).toHaveAttribute("href", "/@alice_dev");
    expect(
      screen.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("settings-section-tabs")).toBeInTheDocument();
    expect(screen.getByTestId("privacy-settings-card")).toBeInTheDocument();
    expect(screen.getByTestId("interaction-controls-card")).toBeInTheDocument();
    expect(privacySettingsCardMock.mock.calls[0][0]).toEqual({
      initialIsPrivate: true,
      pendingRequestsCount: 2,
    });
    expect(interactionControlsCardMock.mock.calls[0][0]).toEqual({
      initialAllowMentions: "following",
      initialDefaultReplyAudience: "mentioned",
      initialHideLikeCounts: true,
    });
  });

  it("falls back to default interaction controls when getUserInteractionControls returns null", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
      isPrivate: false,
    });
    getFollowStateMock.mockResolvedValueOnce({
      status: "none",
      followersCount: 0,
      followingCount: 0,
      pendingRequestsCount: 0,
    });
    getUserInteractionControlsMock.mockResolvedValueOnce(null);

    render(await SettingsPage({ searchParams: Promise.resolve({}) }));

    expect(interactionControlsCardMock.mock.calls[0][0]).toEqual({
      initialAllowMentions: "everyone",
      initialDefaultReplyAudience: "everyone",
      initialHideLikeCounts: false,
    });
  });

  it("renders AppearanceSettingsCard when section=appearance", async () => {
    mockAuthenticatedUser(false);

    render(
      await SettingsPage({
        searchParams: Promise.resolve({ section: "appearance" }),
      }),
    );

    expect(screen.getByTestId("appearance-settings-card")).toBeInTheDocument();
    expect(
      screen.queryByTestId("privacy-settings-card"),
    ).not.toBeInTheDocument();
  });

  it("renders placeholder section copy for notifications, content, and account", async () => {
    for (const section of ["notifications", "content", "account"] as const) {
      mockAuthenticatedUser(false);

      const { unmount } = render(
        await SettingsPage({
          searchParams: Promise.resolve({ section }),
        }),
      );

      expect(
        screen.queryByTestId("privacy-settings-card"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("appearance-settings-card"),
      ).not.toBeInTheDocument();
      expect(settingsSectionTabsMock).toHaveBeenLastCalledWith(
        { activeSection: section },
        undefined,
      );

      unmount();
    }
  });
});
