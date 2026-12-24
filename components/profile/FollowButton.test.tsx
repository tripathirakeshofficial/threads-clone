import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pushMock, refreshMock, toggleFollowActionMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toggleFollowActionMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

vi.mock("@/lib/actions/follow.actions", () => ({
  toggleFollowAction: toggleFollowActionMock,
}));

import FollowButton from "@/components/profile/FollowButton";

describe("components/profile/FollowButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects unauthenticated users to /sign-in", () => {
    render(
      <FollowButton
        targetUserId="507f1f77bcf86cd799439012"
        initialStatus="none"
        isAuthenticated={false}
        fullWidth={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Follow" }));

    expect(pushMock).toHaveBeenCalledWith("/sign-in");
    expect(toggleFollowActionMock).not.toHaveBeenCalled();
  });

  it("toggles follow status and refreshes the router on success", async () => {
    toggleFollowActionMock
      .mockResolvedValueOnce({ success: true, status: "pending" })
      .mockResolvedValueOnce({ success: true, status: "active" });

    render(
      <FollowButton
        targetUserId="507f1f77bcf86cd799439012"
        initialStatus="none"
        isAuthenticated={true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Follow" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Requested" }),
      ).toBeInTheDocument();
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Requested" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Following" }),
      ).toBeInTheDocument();
    });
  });

  it("displays an error message when toggleFollowAction fails", async () => {
    toggleFollowActionMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to update follow status.",
    });

    render(
      <FollowButton
        targetUserId="507f1f77bcf86cd799439012"
        initialStatus="active"
        isAuthenticated={true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Following" }));

    await waitFor(() => {
      expect(
        screen.getByText("Unable to update follow status."),
      ).toBeInTheDocument();
    });
    expect(refreshMock).not.toHaveBeenCalled();
  });
});
