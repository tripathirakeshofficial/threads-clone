// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateNotificationPreferencesActionMock } = vi.hoisted(() => ({
  updateNotificationPreferencesActionMock: vi.fn(),
}));

vi.mock("@/lib/actions/settings.actions", () => ({
  updateNotificationPreferencesAction: updateNotificationPreferencesActionMock,
}));

import NotificationsSettingsCard from "@/components/settings/NotificationsSettingsCard";
import type { NotificationPreferencesState } from "@/database/actions/settings.actions";

const BASE_PREFS: NotificationPreferencesState = {
  pauseAll: false,
  follows: true,
  followRequests: true,
  likes: true,
  replies: true,
  mentions: true,
  communities: true,
  messages: true,
};

describe("components/settings/NotificationsSettingsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders all switches with their initial state", () => {
    render(<NotificationsSettingsCard initialPreferences={BASE_PREFS} />);

    const switches = screen.getAllByRole("switch");
    expect(switches).toHaveLength(8);
    expect(switches[0]).toHaveAttribute("aria-checked", "false");
    expect(switches[1]).toHaveAttribute("aria-checked", "true");
    expect(switches[1]).not.toBeDisabled();
  });

  it("disables category switches when pauseAll is enabled", () => {
    render(
      <NotificationsSettingsCard
        initialPreferences={{ ...BASE_PREFS, pauseAll: true }}
      />,
    );

    const switches = screen.getAllByRole("switch");
    expect(switches[0]).toHaveAttribute("aria-checked", "true");
    expect(switches[0]).not.toBeDisabled();

    for (const categorySwitch of switches.slice(1)) {
      expect(categorySwitch).toBeDisabled();
    }
  });

  it("updates preference optimistically and persists on success", async () => {
    updateNotificationPreferencesActionMock.mockResolvedValueOnce({
      success: true,
      data: { ...BASE_PREFS, pauseAll: true },
      message: "Notification preferences updated.",
    });

    render(<NotificationsSettingsCard initialPreferences={BASE_PREFS} />);

    const pauseSwitch = screen.getAllByRole("switch")[0];
    fireEvent.click(pauseSwitch);

    await waitFor(() => {
      expect(updateNotificationPreferencesActionMock).toHaveBeenCalledWith({
        pauseAll: true,
      });
    });

    await waitFor(() => {
      expect(pauseSwitch).toHaveAttribute("aria-checked", "true");
    });
  });

  it("rolls back the switch and shows an error when the action fails", async () => {
    updateNotificationPreferencesActionMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to update notification preferences right now.",
    });

    render(<NotificationsSettingsCard initialPreferences={BASE_PREFS} />);

    const pauseSwitch = screen.getAllByRole("switch")[0];
    fireEvent.click(pauseSwitch);

    await waitFor(() => {
      expect(
        screen.getByText(
          "Unable to update notification preferences right now.",
        ),
      ).toBeInTheDocument();
    });

    expect(pauseSwitch).toHaveAttribute("aria-checked", "false");
  });
});
