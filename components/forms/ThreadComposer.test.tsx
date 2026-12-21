import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshMock, toastSuccessMock, toastErrorMock, createThreadMock } =
  vi.hoisted(() => ({
    refreshMock: vi.fn(),
    toastSuccessMock: vi.fn(),
    toastErrorMock: vi.fn(),
    createThreadMock: vi.fn(),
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

vi.mock("@/lib/actions/thread.actions", () => ({
  createThread: createThreadMock,
}));

import ThreadComposer from "@/components/forms/ThreadComposer";

describe("components/forms/ThreadComposer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders textarea, character counter, and disabled Post button initially", () => {
    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    expect(textarea).toHaveValue("");
    expect(textarea).toHaveAttribute("maxlength", "500");
    expect(textarea).toHaveAttribute("rows", "3");
    expect(textarea).toBeEnabled();

    expect(screen.getByText("0/500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("updates character count and enables Post only for non-whitespace text", () => {
    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    const postButton = screen.getByRole("button", { name: "Post" });

    fireEvent.change(textarea, { target: { value: "   " } });
    expect(screen.getByText("3/500")).toBeInTheDocument();
    expect(postButton).toBeDisabled();

    fireEvent.change(textarea, { target: { value: "Hello Threads!" } });
    expect(screen.getByText("14/500")).toBeInTheDocument();
    expect(postButton).toBeEnabled();
  });

  it("shows an error alert and skips submission when submitting whitespace-only text", async () => {
    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    const form = textarea.closest("form") as HTMLFormElement;

    fireEvent.change(textarea, { target: { value: "   " } });
    fireEvent.submit(form);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Thread text cannot be empty.",
    );
    expect(createThreadMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("posts the thread, clears the input, shows a success toast, and refreshes the router", async () => {
    createThreadMock.mockResolvedValue({ success: true });

    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    fireEvent.change(textarea, {
      target: { value: "  Shipping tests today!  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "  Shipping tests today!  ",
      });
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Thread created successfully.",
      );
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    expect(textarea).toHaveValue("");
    expect(screen.getByText("0/500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the action error message, error toast, and preserves input on failure", async () => {
    createThreadMock.mockResolvedValue({
      success: false,
      message: "Rate limit exceeded.",
    });

    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    fireEvent.change(textarea, { target: { value: "New post" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Rate limit exceeded.",
    );
    expect(toastErrorMock).toHaveBeenCalledWith("Unable to create thread.");
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
    expect(textarea).toHaveValue("New post");
    expect(screen.getByText("8/500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();
  });

  it("shows a fallback error message, error toast, and preserves input when createThread throws", async () => {
    createThreadMock.mockRejectedValue(new Error("Network error"));

    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    fireEvent.change(textarea, { target: { value: "Retry post" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to publish your thread. Please try again.",
    );
    expect(toastErrorMock).toHaveBeenCalledWith("Unable to create thread.");
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
    expect(textarea).toHaveValue("Retry post");
    expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();
  });

  it("clears a previous error message when submitting again", async () => {
    createThreadMock
      .mockResolvedValueOnce({
        success: false,
        message: "Temporary failure.",
      })
      .mockResolvedValueOnce({ success: true });

    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    fireEvent.change(textarea, { target: { value: "Second attempt" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Temporary failure.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Thread created successfully.",
      );
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(textarea).toHaveValue("");
  });

  it("disables controls and shows Publishing... while submission is pending", async () => {
    let resolveCreate!: (value: { success: boolean }) => void;
    createThreadMock.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );

    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    fireEvent.change(textarea, { target: { value: "Pending thread" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    expect(
      await screen.findByRole("button", { name: "Publishing..." }),
    ).toBeDisabled();
    expect(textarea).toBeDisabled();

    await act(async () => {
      resolveCreate({ success: true });
    });

    await waitFor(() => {
      expect(textarea).toBeEnabled();
      expect(textarea).toHaveValue("");
      expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    });
  });
});
