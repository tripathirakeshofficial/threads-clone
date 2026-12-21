import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import LeaveCommunityDialog from "@/components/communities/LeaveCommunityDialog";

describe("components/communities/LeaveCommunityDialog", () => {
  const defaultProps = {
    communityName: "Next.js Builders",
    open: true,
    isLeaving: false,
    onOpenChange: vi.fn(),
    onConfirmLeave: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders title, community description, and enabled action buttons when open", () => {
    render(<LeaveCommunityDialog {...defaultProps} />);

    expect(screen.getByText("Leave this Community?")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Are you sure you want to leave Next.js Builders? You will lose access to its private content. You can request to join again if the Community is private.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Leave Community" }),
    ).toBeEnabled();
  });

  it("does not render dialog content when closed", () => {
    render(<LeaveCommunityDialog {...defaultProps} open={false} />);

    expect(screen.queryByText("Leave this Community?")).not.toBeInTheDocument();
  });

  it("calls onConfirmLeave without closing the dialog when confirmed", () => {
    render(<LeaveCommunityDialog {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Leave Community" }));

    expect(defaultProps.onConfirmLeave).toHaveBeenCalledTimes(1);
    expect(defaultProps.onOpenChange).not.toHaveBeenCalled();
  });

  it("calls onOpenChange(false) when Cancel is clicked and not leaving", () => {
    render(<LeaveCommunityDialog {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("disables buttons and shows pending label when isLeaving is true", () => {
    render(<LeaveCommunityDialog {...defaultProps} isLeaving />);

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Leaving..." })).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Leave Community" }),
    ).not.toBeInTheDocument();
  });

  it("forwards onOpenChange on Escape when not leaving and blocks it while leaving", () => {
    const { rerender } = render(<LeaveCommunityDialog {...defaultProps} />);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);

    vi.clearAllMocks();

    rerender(<LeaveCommunityDialog {...defaultProps} isLeaving />);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(defaultProps.onOpenChange).not.toHaveBeenCalled();
  });
});
