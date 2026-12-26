import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  refreshMock,
  toastSuccessMock,
  toastErrorMock,
  toastWarningMock,
  createThreadMock,
  startUploadMock,
} = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastWarningMock: vi.fn(),
  createThreadMock: vi.fn(),
  startUploadMock: vi.fn(),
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
    warning: toastWarningMock,
  },
}));

vi.mock("@/lib/actions/thread.actions", () => ({
  createThread: createThreadMock,
}));

vi.mock("@/lib/uploadthing", () => ({
  useUploadThing: () => ({
    startUpload: startUploadMock,
  }),
}));

import ReplyComposer from "@/components/forms/ReplyComposer";
import { MAX_THREAD_IMAGES } from "@/lib/validations/thread";

describe("components/forms/ReplyComposer", () => {
  let objectUrlCounter = 0;
  let createObjectURLMock: ReturnType<typeof vi.fn>;
  let revokeObjectURLMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    objectUrlCounter = 0;
    createObjectURLMock = vi.fn(() => `blob:preview-${++objectUrlCounter}`);
    revokeObjectURLMock = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectURLMock,
      revokeObjectURL: revokeObjectURLMock,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const createImageFile = (name: string, type = "image/png") =>
    new File(["binary"], name, { type });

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
      "Reply must include text or at least one image.",
    );
    expect(createThreadMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("posts the reply, clears the input, shows a success toast, calls onSuccess, and refreshes the router", async () => {
    createThreadMock.mockResolvedValue({ success: true });
    const onSuccessMock = vi.fn();

    render(<ReplyComposer threadId="thread_123" onSuccess={onSuccessMock} />);

    const textarea = screen.getByPlaceholderText("Write a reply...");
    fireEvent.change(textarea, { target: { value: "  Helpful breakdown!  " } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    await waitFor(() => {
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "  Helpful breakdown!  ",
        media: [],
        parentId: "thread_123",
      });
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Reply posted successfully.",
      );
      expect(onSuccessMock).toHaveBeenCalledTimes(1);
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
        media: [],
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

  it("selects images, warns on non-images or overflow, removes an image, and revokes remaining URLs on unmount", () => {
    const { container, unmount } = render(
      <ReplyComposer threadId="thread_123" />,
    );

    const addButton = screen.getByRole("button", {
      name: `Add images (0/${MAX_THREAD_IMAGES})`,
    });
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const inputClickSpy = vi.spyOn(fileInput, "click");

    fireEvent.click(addButton);
    expect(inputClickSpy).toHaveBeenCalledTimes(1);

    // Empty selection is ignored
    fireEvent.change(fileInput, { target: { files: [] } });
    expect(
      screen.queryByAltText(/Selected attachment/),
    ).not.toBeInTheDocument();

    // Mix of valid images (over limit) and a non-image file
    const files = [
      ...Array.from({ length: MAX_THREAD_IMAGES + 1 }, (_, i) =>
        createImageFile(`img-${i + 1}.png`),
      ),
      createImageFile("notes.txt", "text/plain"),
    ];

    fireEvent.change(fileInput, { target: { files } });

    expect(toastWarningMock).toHaveBeenCalledWith(
      "Only image files are allowed.",
    );
    expect(toastWarningMock).toHaveBeenCalledWith(
      `Only the first ${MAX_THREAD_IMAGES} images were added.`,
    );
    expect(
      screen.getByText(`${MAX_THREAD_IMAGES}/${MAX_THREAD_IMAGES} images`),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `Add images (${MAX_THREAD_IMAGES}/${MAX_THREAD_IMAGES})`,
      }),
    ).toBeDisabled();

    // Selecting more when already at limit warns and does not add
    fireEvent.change(fileInput, {
      target: { files: [createImageFile("extra.png")] },
    });
    expect(toastWarningMock).toHaveBeenCalledWith(
      `You can upload up to ${MAX_THREAD_IMAGES} images.`,
    );

    // Remove first image
    fireEvent.click(screen.getByRole("button", { name: "Remove image 1" }));
    expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:preview-1");
    expect(
      screen.getByText(`${MAX_THREAD_IMAGES - 1}/${MAX_THREAD_IMAGES} images`),
    ).toBeInTheDocument();

    // Unmount revokes remaining object URLs
    unmount();
    expect(revokeObjectURLMock).toHaveBeenCalledTimes(MAX_THREAD_IMAGES);
  });

  it("uploads images and submits an image-only reply", async () => {
    startUploadMock.mockResolvedValue([
      { ufsUrl: "https://utfs.io/f/img1.png", key: "k1" },
    ]);
    createThreadMock.mockResolvedValue({ success: true });

    const { container } = render(<ReplyComposer threadId="thread_123" />);
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    fireEvent.change(fileInput, {
      target: { files: [createImageFile("photo.png")] },
    });

    const submitButton = screen.getByRole("button", { name: "Reply" });
    expect(submitButton).toBeEnabled();

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(startUploadMock).toHaveBeenCalledTimes(1);
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "",
        media: [{ url: "https://utfs.io/f/img1.png", key: "k1" }],
        parentId: "thread_123",
      });
      expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:preview-1");
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Reply posted successfully.",
      );
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
  });

  it("shows an error alert and skips createThread when image upload fails", async () => {
    startUploadMock.mockResolvedValue(undefined);

    const { container } = render(<ReplyComposer threadId="thread_123" />);
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    fireEvent.change(fileInput, {
      target: { files: [createImageFile("photo.png")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to upload images. Please try again.",
    );
    expect(toastErrorMock).toHaveBeenCalledWith(
      "Failed to upload images. Please try again.",
    );
    expect(createThreadMock).not.toHaveBeenCalled();
  });
});
