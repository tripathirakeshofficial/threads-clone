import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  refreshMock,
  toastSuccessMock,
  toastErrorMock,
  approveCommunityRequestMock,
  rejectCommunityRequestMock,
} = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  approveCommunityRequestMock: vi.fn(),
  rejectCommunityRequestMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

vi.mock("@/lib/actions/community-request.actions", () => ({
  approveCommunityRequest: approveCommunityRequestMock,
  rejectCommunityRequest: rejectCommunityRequestMock,
}));

import CommunityRequestActions from "@/components/communities/CommunityRequestActions";

describe("components/communities/CommunityRequestActions", () => {
  const defaultProps = {
    publicId: "comm_123",
    applicantUserId: "user_456",
    applicantName: "Alice",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders role select, Approve, and Reject buttons with the dialog closed initially", () => {
    render(<CommunityRequestActions {...defaultProps} />);

    expect(
      screen.getByRole("combobox", { name: "Assign role for Alice" }),
    ).toHaveValue("member");
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reject" })).toBeEnabled();
    expect(
      screen.queryByText("Reject membership request?"),
    ).not.toBeInTheDocument();
  });

  it("approves the request with default member role, shows a success toast, and refreshes the router", async () => {
    approveCommunityRequestMock.mockResolvedValue({
      success: true,
      message: "Request approved.",
    });

    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(approveCommunityRequestMock).toHaveBeenCalledWith(
        "comm_123",
        "user_456",
        "member",
      );
      expect(toastSuccessMock).toHaveBeenCalledWith("Request approved.");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("approves the request with a selected moderator role", async () => {
    approveCommunityRequestMock.mockResolvedValue({
      success: true,
      message: "Request approved.",
    });

    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.change(
      screen.getByRole("combobox", { name: "Assign role for Alice" }),
      { target: { value: "moderator" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(approveCommunityRequestMock).toHaveBeenCalledWith(
        "comm_123",
        "user_456",
        "moderator",
      );
      expect(toastSuccessMock).toHaveBeenCalledWith("Request approved.");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
  });

  it("shows an error toast and does not refresh when approval fails", async () => {
    approveCommunityRequestMock.mockResolvedValue({
      success: false,
      message: "Unable to approve request.",
    });

    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Unable to approve request.");
    });
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("disables role select, Approve, and Reject while approval is pending", async () => {
    let resolveApprove!: (value: { success: boolean; message: string }) => void;
    approveCommunityRequestMock.mockReturnValue(
      new Promise((resolve) => {
        resolveApprove = resolve;
      }),
    );

    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    const pendingButton = await screen.findByRole("button", {
      name: "Please wait...",
    });
    expect(pendingButton).toBeDisabled();
    expect(
      screen.getByRole("combobox", { name: "Assign role for Alice" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled();

    await act(async () => {
      resolveApprove({ success: true, message: "Request approved." });
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Request approved.");
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("opens the rejection dialog with applicant details and closes on Cancel", () => {
    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));

    expect(screen.getByText("Reject membership request?")).toBeInTheDocument();
    expect(
      screen.getByText(/reject Alice's request to join this Community/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByText("Reject membership request?"),
    ).not.toBeInTheDocument();
    expect(rejectCommunityRequestMock).not.toHaveBeenCalled();
  });

  it("rejects the request, closes the dialog, shows a success toast, and refreshes", async () => {
    rejectCommunityRequestMock.mockResolvedValue({
      success: true,
      message: "Request rejected.",
    });

    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm rejection" }));

    await waitFor(() => {
      expect(rejectCommunityRequestMock).toHaveBeenCalledWith(
        "comm_123",
        "user_456",
      );
      expect(
        screen.queryByText("Reject membership request?"),
      ).not.toBeInTheDocument();
      expect(toastSuccessMock).toHaveBeenCalledWith("Request rejected.");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and shows an error toast when rejection fails", async () => {
    rejectCommunityRequestMock.mockResolvedValue({
      success: false,
      message: "Unable to reject request.",
    });

    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm rejection" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Unable to reject request.");
    });
    expect(screen.getByText("Reject membership request?")).toBeInTheDocument();
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and disables dialog actions while rejection is pending", async () => {
    let resolveReject!: (value: { success: boolean; message: string }) => void;
    rejectCommunityRequestMock.mockReturnValue(
      new Promise((resolve) => {
        resolveReject = resolve;
      }),
    );

    render(<CommunityRequestActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm rejection" }));

    const confirmPending = await screen.findByRole("button", {
      name: "Please wait...",
    });
    expect(confirmPending).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByText("Reject membership request?")).toBeInTheDocument();

    await act(async () => {
      resolveReject({ success: true, message: "Request rejected." });
    });

    await waitFor(() => {
      expect(
        screen.queryByText("Reject membership request?"),
      ).not.toBeInTheDocument();
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Request rejected.");
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
