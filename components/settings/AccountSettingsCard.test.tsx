// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signOutMock, deactivateAccountActionMock, deleteAccountActionMock } =
  vi.hoisted(() => ({
    signOutMock: vi.fn(),
    deactivateAccountActionMock: vi.fn(),
    deleteAccountActionMock: vi.fn(),
  }));

vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut: signOutMock }),
}));

vi.mock("@/lib/actions/settings.actions", () => ({
  deactivateAccountAction: deactivateAccountActionMock,
  deleteAccountAction: deleteAccountActionMock,
}));

import AccountSettingsCard from "@/components/settings/AccountSettingsCard";

describe("components/settings/AccountSettingsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders account info and profile link", () => {
    render(
      <AccountSettingsCard
        name="Rakesh"
        username="rakesh"
        clerkId="user_123"
      />,
    );

    expect(screen.getByText("Rakesh")).toBeInTheDocument();
    expect(screen.getByText("@rakesh")).toBeInTheDocument();
    expect(screen.getByText("user_123")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view profile/i })).toHaveAttribute(
      "href",
      "/@rakesh",
    );
  });

  it("deactivates account on confirmation and calls signOut", async () => {
    deactivateAccountActionMock.mockResolvedValueOnce({
      success: true,
      message: "Your account has been deactivated. Signing you out...",
    });
    signOutMock.mockResolvedValueOnce(undefined);

    render(
      <AccountSettingsCard
        name="Rakesh"
        username="rakesh"
        clerkId="user_123"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /deactivate account/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /confirm deactivation/i }),
    );

    await waitFor(() => {
      expect(deactivateAccountActionMock).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(signOutMock).toHaveBeenCalledTimes(1);
    });
  });

  it("shows an error if deactivation fails", async () => {
    deactivateAccountActionMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to deactivate your account right now.",
    });

    render(
      <AccountSettingsCard
        name="Rakesh"
        username="rakesh"
        clerkId="user_123"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /deactivate account/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /confirm deactivation/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText("Unable to deactivate your account right now."),
      ).toBeInTheDocument();
    });

    expect(signOutMock).not.toHaveBeenCalled();
  });

  it("requires exact DELETE <username> phrase before calling deleteAccountAction", async () => {
    deleteAccountActionMock.mockResolvedValueOnce({
      success: true,
      message: "Your account has been permanently deleted.",
    });
    signOutMock.mockResolvedValueOnce(undefined);

    render(
      <AccountSettingsCard
        name="Rakesh"
        username="rakesh"
        clerkId="user_123"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /delete account/i }));

    const input = screen.getByLabelText("Confirmation phrase");
    const confirmButton = screen.getByRole("button", {
      name: /confirm deletion/i,
    });

    // Wrong phrase
    fireEvent.change(input, { target: { value: "delete rakesh" } });
    fireEvent.click(confirmButton);

    expect(
      screen.getByText('Type "DELETE rakesh" to confirm account deletion.'),
    ).toBeInTheDocument();
    expect(deleteAccountActionMock).not.toHaveBeenCalled();

    // Exact phrase
    fireEvent.change(input, { target: { value: "DELETE rakesh" } });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deleteAccountActionMock).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(signOutMock).toHaveBeenCalledTimes(1);
    });
  });

  it("supports canceling confirmation dialogs and shows an error when deletion fails", async () => {
    deleteAccountActionMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to delete your account right now.",
    });

    render(
      <AccountSettingsCard
        name="Rakesh"
        username="rakesh"
        clerkId="user_123"
      />,
    );

    // Open and cancel deactivation
    fireEvent.click(
      screen.getByRole("button", { name: /deactivate account/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(
      screen.queryByRole("button", { name: /confirm deactivation/i }),
    ).not.toBeInTheDocument();

    // Open and cancel deletion
    fireEvent.click(screen.getByRole("button", { name: /delete account/i }));
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(
      screen.queryByLabelText("Confirmation phrase"),
    ).not.toBeInTheDocument();

    // Re-open deletion and trigger server error
    fireEvent.click(screen.getByRole("button", { name: /delete account/i }));
    fireEvent.change(screen.getByLabelText("Confirmation phrase"), {
      target: { value: "DELETE rakesh" },
    });
    fireEvent.click(screen.getByRole("button", { name: /confirm deletion/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Unable to delete your account right now."),
      ).toBeInTheDocument();
    });
    expect(signOutMock).not.toHaveBeenCalled();
  });
});
