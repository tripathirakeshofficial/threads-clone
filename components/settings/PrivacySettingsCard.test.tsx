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
    vi.clearAllMocks();
  });

  it("shows pending request warning when private and clears it after switching to public", async () => {
    updateAccountPrivacyActionMock.mockResolvedValueOnce({
      success: true,
      isPrivate: false,
      approvedCount: 1,
    });

    render(
      <PrivacySettingsCard initialIsPrivate={true} pendingRequestsCount={1} />,
    );

    const toggle = screen.getByRole("switch", {
      name: "Toggle private account",
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByText(
        /automatically approve your 1 pending follow request\./i,
      ),
    ).toBeInTheDocument();

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-checked", "false");
      expect(screen.getByText("Privacy settings updated.")).toBeInTheDocument();
    });

    expect(
      screen.queryByText(/automatically approve/i),
    ).not.toBeInTheDocument();
  });

  it("switches from public to private and displays fallback error feedback on failure", async () => {
    updateAccountPrivacyActionMock
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({
        success: true,
        isPrivate: true,
        message: "Your account is now private.",
      });

    render(
      <PrivacySettingsCard initialIsPrivate={false} pendingRequestsCount={0} />,
    );

    const toggle = screen.getByRole("switch", {
      name: "Toggle private account",
    });
    fireEvent.click(toggle);

    await waitFor(() => {
      expect(
        screen.getByText("Unable to update privacy settings."),
      ).toBeInTheDocument();
    });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-checked", "true");
      expect(
        screen.getByText("Your account is now private."),
      ).toBeInTheDocument();
    });
  });
});
