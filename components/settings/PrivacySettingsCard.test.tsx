import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateAccountPrivacyActionMock } = vi.hoisted(() => ({
  updateAccountPrivacyActionMock: vi.fn(),
}));

vi.mock("@/lib/actions/follow.actions", () => ({
  updateAccountPrivacyAction: updateAccountPrivacyActionMock,
}));

import PrivacySettingsCard from "@/components/settings/PrivacySettingsCard";

describe("components/settings/PrivacySettingsCard", () => {
  beforeEach(() => {
    updateAccountPrivacyActionMock.mockReset();
  });

  it("shows pending request warning when private and clears it after switching to public", async () => {
    updateAccountPrivacyActionMock.mockResolvedValueOnce({
      success: true,
      isPrivate: false,
      message: "Your account is now public.",
    });

    render(
      <PrivacySettingsCard initialIsPrivate={true} pendingRequestsCount={3} />,
    );

    const toggle = screen.getByRole("switch", {
      name: "Toggle private account",
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/pending follow requests/i)).toBeInTheDocument();

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(updateAccountPrivacyActionMock).toHaveBeenCalledWith(false);
      expect(toggle).toHaveAttribute("aria-checked", "false");
      expect(
        screen.getByText("Your account is now public."),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/pending follow requests/i),
    ).not.toBeInTheDocument();
  });

  it("switches from public to private and displays fallback error feedback on failure", async () => {
    updateAccountPrivacyActionMock
      .mockResolvedValueOnce({
        success: true,
        isPrivate: true,
        message: "Your account is now private.",
      })
      .mockResolvedValueOnce({
        success: false,
      });

    render(
      <PrivacySettingsCard initialIsPrivate={false} pendingRequestsCount={0} />,
    );

    const toggle = screen.getByRole("switch", {
      name: "Toggle private account",
    });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(updateAccountPrivacyActionMock).toHaveBeenNthCalledWith(1, true);
      expect(toggle).toHaveAttribute("aria-checked", "true");
      expect(
        screen.getByText("Your account is now private."),
      ).toBeInTheDocument();
    });

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(updateAccountPrivacyActionMock).toHaveBeenNthCalledWith(2, false);
      expect(toggle).toHaveAttribute("aria-checked", "true");
      expect(
        screen.getByText("Unable to update privacy settings."),
      ).toBeInTheDocument();
    });
  });
});
