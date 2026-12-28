import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  redirectMock,
  getUserByClerkIdMock,
  getFollowStateMock,
  getUserInteractionControlsMock,
  getUserNotificationPreferencesMock,
  getUserContentPreferencesMock,
  settingsSectionTabsMock,
  privacySettingsCardMock,
  appearanceSettingsCardMock,
  interactionControlsCardMock,
  notificationsSettingsCardMock,
  contentSettingsCardMock,
  accountSettingsCardMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getFollowStateMock: vi.fn(),
  getUserInteractionControlsMock: vi.fn(),
  getUserNotificationPreferencesMock: vi.fn(),
  getUserContentPreferencesMock: vi.fn(),
  settingsSectionTabsMock: vi.fn(),
  privacySettingsCardMock: vi.fn(),
  appearanceSettingsCardMock: vi.fn(),
  interactionControlsCardMock: vi.fn(),
  notificationsSettingsCardMock: vi.fn(),
  contentSettingsCardMock: vi.fn(),
  accountSettingsCardMock: vi.fn(),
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
  getUserNotificationPreferences: getUserNotificationPreferencesMock,
  getUserContentPreferences: getUserContentPreferencesMock,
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

vi.mock("@/components/settings/NotificationsSettingsCard", () => ({
  default: notificationsSettingsCardMock,
}));

vi.mock("@/components/settings/ContentSettingsCard", () => ({
  default: contentSettingsCardMock,
}));

vi.mock("@/components/settings/AccountSettingsCard", () => ({
  default: accountSettingsCardMock,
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
    notificationsSettingsCardMock.mockImplementation(() => (
      <div data-testid="notifications-settings-card" />
    ));
    contentSettingsCardMock.mockImplementation(() => (
      <div data-testid="content-settings-card" />
    ));
    accountSettingsCardMock.mockImplementation(() => (
      <div data-testid="account-settings-card" />
    ));
    getUserNotificationPreferencesMock.mockResolvedValue({
      pauseAll: false,
      follows: true,
      followRequests: true,
      likes: true,
      replies: true,
      mentions: true,
      communities: true,
      messages: true,
    });
    getUserContentPreferencesMock.mockResolvedValue({
      defaultFeed: "for_you",
      hideSensitiveMedia: false,
      hiddenWords: [],
    });
  });

  const mockAuthenticatedUser = (isPrivate = false) => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      name: "Alice Dev",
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
      hideCounts: true,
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
      initialHideCounts: true,
    });
  });

  it("falls back to default interaction controls when getUserInteractionControls returns null", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      name: "Alice Dev",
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
      initialHideCounts: false,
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

  it("renders the matching section cards for notifications, content, and account", async () => {
    const cases = [
      {
        section: "notifications" as const,
        testId: "notifications-settings-card",
      },
      { section: "content" as const, testId: "content-settings-card" },
      { section: "account" as const, testId: "account-settings-card" },
    ];

    for (const { section, testId } of cases) {
      mockAuthenticatedUser(false);

      const { unmount } = render(
        await SettingsPage({
          searchParams: Promise.resolve({ section }),
        }),
      );

      expect(screen.getByTestId(testId)).toBeInTheDocument();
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
