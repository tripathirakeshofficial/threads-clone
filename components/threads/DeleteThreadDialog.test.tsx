import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import DeleteThreadDialog from "@/components/threads/DeleteThreadDialog";

describe("components/threads/DeleteThreadDialog", () => {
  const defaultProps = {
    open: true,
    isReply: false,
    isPending: false,
    errorMessage: "",
    onOpenChange: vi.fn(),
    onCancel: vi.fn(),
    onConfirm: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders thread deletion copy and triggers cancel and confirm callbacks", () => {
    render(<DeleteThreadDialog {...defaultProps} />);

    expect(screen.getByText("Delete this thread?")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This thread and all its replies will be permanently deleted. This action cannot be undone.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Yes, delete thread" }));
    expect(defaultProps.onConfirm).toHaveBeenCalledTimes(1);
  });

  it("renders reply deletion copy when isReply is true", () => {
    render(<DeleteThreadDialog {...defaultProps} isReply />);

    expect(screen.getByText("Delete this reply?")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This reply will be permanently deleted. The parent thread and other replies will remain.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Yes, delete reply" }),
    ).toBeInTheDocument();
  });

  it("does not render dialog content when closed", () => {
    render(<DeleteThreadDialog {...defaultProps} open={false} />);

    expect(screen.queryByText("Delete this thread?")).not.toBeInTheDocument();
  });

  it("renders an alert when errorMessage is provided", () => {
    render(
      <DeleteThreadDialog
        {...defaultProps}
        errorMessage="Unable to delete thread."
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to delete thread.",
    );
  });

  it("disables buttons and shows pending label when isPending is true", () => {
    render(<DeleteThreadDialog {...defaultProps} isPending />);

    const cancelButton = screen.getByRole("button", { name: "No" });
    const confirmButton = screen.getByRole("button", { name: "Deleting..." });

    expect(cancelButton).toBeDisabled();
    expect(confirmButton).toBeDisabled();
  });

  it("forwards onOpenChange when not pending and blocks it while pending", () => {
    const { rerender } = render(<DeleteThreadDialog {...defaultProps} />);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);

    vi.clearAllMocks();

    rerender(<DeleteThreadDialog {...defaultProps} isPending />);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(defaultProps.onOpenChange).not.toHaveBeenCalled();
  });
});
