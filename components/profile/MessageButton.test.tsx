import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pushMock, toastErrorMock, startDirectConversationActionMock } =
  vi.hoisted(() => ({
    pushMock: vi.fn(),
    toastErrorMock: vi.fn(),
    startDirectConversationActionMock: vi.fn(),
  }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("sonner", () => ({
  toast: { error: toastErrorMock },
}));

vi.mock("@/lib/actions/message.actions", () => ({
  startDirectConversationAction: startDirectConversationActionMock,
}));

import MessageButton from "@/components/profile/MessageButton";

describe("components/profile/MessageButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("navigates to conversation on success", async () => {
    startDirectConversationActionMock.mockResolvedValueOnce({
      success: true,
      conversationId: "conv_42",
    });

    render(<MessageButton targetUserId="user_2" />);
    fireEvent.click(screen.getByRole("button", { name: /message/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/conversations/conv_42");
    });
  });

  it("shows toast error on failure", async () => {
    startDirectConversationActionMock.mockResolvedValueOnce({
      success: false,
      message: "Sign in required.",
    });

    render(<MessageButton targetUserId="user_2" />);
    fireEvent.click(screen.getByRole("button", { name: /message/i }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Sign in required.");
    });
    expect(pushMock).not.toHaveBeenCalled();
  });
});
