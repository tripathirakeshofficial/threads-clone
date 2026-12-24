import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  redirectMock,
  getUserByClerkIdMock,
  getFollowStateMock,
  privacySettingsCardMock,
  appearanceSettingsCardMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getFollowStateMock: vi.fn(),
  privacySettingsCardMock: vi.fn(),
  appearanceSettingsCardMock: vi.fn(),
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

vi.mock("@/components/settings/PrivacySettingsCard", () => ({
  default: privacySettingsCardMock,
}));

vi.mock("@/components/settings/AppearanceSettingsCard", () => ({
  default: appearanceSettingsCardMock,
}));

import SettingsPage from "@/app/(root)/settings/page";

describe("app/(root)/settings/page", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    privacySettingsCardMock.mockImplementation(() => (
      <div data-testid="privacy-settings-card" />
    ));
    appearanceSettingsCardMock.mockImplementation(() => (
      <div data-testid="appearance-settings-card" />
    ));
  });

  it("redirects signed-out users to /sign-in", async () => {
    authMock.mockResolvedValueOnce({ userId: null });

    await expect(SettingsPage()).rejects.toThrow("NEXT_REDIRECT:/sign-in");
    expect(redirectMock).toHaveBeenCalledWith("/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects users without a database profile to /onboarding", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(SettingsPage()).rejects.toThrow("NEXT_REDIRECT:/onboarding");
    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
    expect(getFollowStateMock).not.toHaveBeenCalled();
  });

  it("renders settings header, back link, and privacy/appearance cards", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice_dev",
      isPrivate: true,
    });
    getFollowStateMock.mockResolvedValueOnce({
      status: "none",
      followersCount: 5,
      followingCount: 3,
      pendingRequestsCount: 2,
    });

    render(await SettingsPage());

    expect(getFollowStateMock).toHaveBeenCalledWith("user_1", "user_1");
    expect(
      screen.getByRole("link", { name: /back to profile/i }),
    ).toHaveAttribute("href", "/@alice_dev");
    expect(
      screen.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("privacy-settings-card")).toBeInTheDocument();
    expect(screen.getByTestId("appearance-settings-card")).toBeInTheDocument();
    expect(privacySettingsCardMock.mock.calls[0][0]).toEqual({
      initialIsPrivate: true,
      pendingRequestsCount: 2,
    });
  });
});
