import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    ...props
  }: {
    src: string;
    alt: string;
    [key: string]: unknown;
  }) => <img src={src} alt={alt} {...props} />,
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

import ReplyComposer from "@/components/forms/ReplyComposer";

describe("components/forms/ReplyComposer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("renders textarea, character counter, and disabled Reply button initially", () => {
    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    expect(textarea).toHaveValue("");
    expect(textarea).toHaveAttribute("maxlength", "500");
    expect(textarea).toHaveAttribute("rows", "3");
    expect(textarea).toBeEnabled();

    expect(screen.getByText("0/500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reply" })).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("updates character count and enables Reply only for non-whitespace text", () => {
    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    const replyButton = screen.getByRole("button", { name: "Reply" });

    fireEvent.change(textarea, { target: { value: "   " } });
    expect(screen.getByText("3/500")).toBeInTheDocument();
    expect(replyButton).toBeDisabled();

    fireEvent.change(textarea, { target: { value: "Great thread!" } });
    expect(screen.getByText("13/500")).toBeInTheDocument();
    expect(replyButton).toBeEnabled();
  });

  it("shows an error alert and skips submission when submitting whitespace-only text", async () => {
    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    const form = textarea.closest("form") as HTMLFormElement;

    fireEvent.change(textarea, { target: { value: "   " } });
    fireEvent.submit(form);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Reply text cannot be empty.",
    );
    expect(createThreadMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("posts the reply, clears the input, shows a success toast, and refreshes the router", async () => {
    createThreadMock.mockResolvedValue({ success: true });

    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    fireEvent.change(textarea, { target: { value: "  Helpful breakdown!  " } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    await waitFor(() => {
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "  Helpful breakdown!  ",
        parentId: "thread_123",
      });
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Reply posted successfully.",
      );
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    expect(textarea).toHaveValue("");
    expect(screen.getByText("0/500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reply" })).toBeDisabled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("submits on Enter and allows Shift+Enter without submitting", async () => {
    createThreadMock.mockResolvedValue({ success: true });

    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    fireEvent.change(textarea, { target: { value: "Quick reply" } });

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    expect(createThreadMock).not.toHaveBeenCalled();

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    await waitFor(() => {
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "Quick reply",
        parentId: "thread_123",
      });
    });
  });

  it("does not submit on Enter while hashtag autocomplete is loading and inserts on Enter when loaded", async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        hashtags: [{ tag: "nextjs", count: 4 }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText(
      "Write a reply...",
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, {
      target: { value: "Check #nex", selectionStart: 10 },
    });

    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(createThreadMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(screen.getByRole("listbox")).toBeInTheDocument();

    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(textarea).toHaveValue("Check #nextjs ");
    expect(createThreadMock).not.toHaveBeenCalled();
  });

  it("shows the action error message, error toast, and preserves input on failure", async () => {
    createThreadMock.mockResolvedValue({
      success: false,
      message: "Parent thread was not found.",
    });

    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    fireEvent.change(textarea, { target: { value: "My reply" } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Parent thread was not found.",
    );
    expect(toastErrorMock).toHaveBeenCalledWith("Unable to post reply.");
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
    expect(textarea).toHaveValue("My reply");
    expect(screen.getByText("8/500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reply" })).toBeEnabled();
  });

  it("shows a fallback error message, error toast, and preserves input when createThread throws", async () => {
    createThreadMock.mockRejectedValue(new Error("Network error"));

    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    fireEvent.change(textarea, { target: { value: "Retry me" } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to publish your reply. Please try again.",
    );
    expect(toastErrorMock).toHaveBeenCalledWith("Unable to post reply.");
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
    expect(textarea).toHaveValue("Retry me");
    expect(screen.getByRole("button", { name: "Reply" })).toBeEnabled();
  });

  it("clears a previous error message when submitting again", async () => {
    createThreadMock
      .mockResolvedValueOnce({
        success: false,
        message: "Temporary failure.",
      })
      .mockResolvedValueOnce({ success: true });

    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    fireEvent.change(textarea, { target: { value: "Second try" } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Temporary failure.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Reply posted successfully.",
      );
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(textarea).toHaveValue("");
  });

  it("disables controls and shows Replying... while submission is pending", async () => {
    let resolveCreate!: (value: { success: boolean }) => void;
    createThreadMock.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );

    render(<ReplyComposer threadId="thread_123" />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    fireEvent.change(textarea, { target: { value: "Pending reply" } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    expect(
      await screen.findByRole("button", { name: "Replying..." }),
    ).toBeDisabled();
    expect(textarea).toBeDisabled();

    await act(async () => {
      resolveCreate({ success: true });
    });

    await waitFor(() => {
      expect(textarea).toBeEnabled();
      expect(textarea).toHaveValue("");
      expect(screen.getByRole("button", { name: "Reply" })).toBeDisabled();
    });
  });
});
