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

import ThreadComposer from "@/components/forms/ThreadComposer";

describe("components/forms/ThreadComposer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(
      (file: Blob) => `blob:preview-${(file as File).name}`,
    );
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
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
      "Thread must include text or at least one image.",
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
        media: [],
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

  it("submits on Enter and allows Shift+Enter without submitting", async () => {
    createThreadMock.mockResolvedValue({ success: true });

    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    fireEvent.change(textarea, { target: { value: "Line one" } });

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    expect(createThreadMock).not.toHaveBeenCalled();

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    await waitFor(() => {
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "Line one",
        media: [],
      });
    });
  });

  it("does not submit on Enter while autocomplete suggestions are loading and inserts on Enter when loaded", async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tab: "usernames",
        results: [
          {
            type: "usernames",
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
        counts: { people: 0, usernames: 1, threads: 0 },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<ThreadComposer />);

    const textarea = screen.getByPlaceholderText(
      "What's happening?",
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, {
      target: { value: "Hello @ali", selectionStart: 10 },
    });

    // Loading state: Enter should neither submit nor insert.
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(createThreadMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(screen.getByRole("listbox")).toBeInTheDocument();

    // Selecting with Enter inserts @alice without submitting the form.
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(textarea).toHaveValue("Hello @alice ");
    expect(createThreadMock).not.toHaveBeenCalled();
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
    expect(screen.getByText("10/500")).toBeInTheDocument();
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

  it("selects images via the + button, removes an image, and posts an image-only thread", async () => {
    startUploadMock.mockResolvedValue([
      { ufsUrl: "https://abc.ufs.sh/f/one.png", key: "k1" },
    ]);
    createThreadMock.mockResolvedValue({ success: true });

    const { container } = render(<ThreadComposer />);
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const clickSpy = vi.spyOn(fileInput, "click");

    fireEvent.click(screen.getByRole("button", { name: "Add images (0/5)" }));
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const file1 = new File(["img1"], "one.png", { type: "image/png" });
    const file2 = new File(["img2"], "two.png", { type: "image/png" });

    fireEvent.change(fileInput, { target: { files: [file1, file2] } });

    expect(screen.getByText("2/5 images")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Remove image 2" }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-two.png");
    expect(screen.getByText("1/5 images")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(startUploadMock).toHaveBeenCalledWith([file1]);
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "",
        media: [{ url: "https://abc.ufs.sh/f/one.png", key: "k1" }],
      });
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Thread created successfully.",
      );
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    expect(screen.queryByText(/\/5 images/)).not.toBeInTheDocument();
  });

  it("warns on non-image files, trims selections over 5 images, and blocks further uploads at the limit", () => {
    const { container } = render(<ThreadComposer />);
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    fireEvent.change(fileInput, { target: { files: [] } });
    expect(toastWarningMock).not.toHaveBeenCalled();

    const nonImage = new File(["txt"], "notes.txt", { type: "text/plain" });
    const images = Array.from(
      { length: 6 },
      (_, i) => new File([`img${i}`], `img${i}.png`, { type: "image/png" }),
    );

    fireEvent.change(fileInput, { target: { files: [nonImage, ...images] } });

    expect(toastWarningMock).toHaveBeenCalledWith(
      "Only image files are allowed.",
    );
    expect(toastWarningMock).toHaveBeenCalledWith(
      "Only the first 5 images were added.",
    );
    expect(screen.getByText("5/5 images")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add images (5/5)" }),
    ).toBeDisabled();

    toastWarningMock.mockClear();
    fireEvent.change(fileInput, { target: { files: [images[0]] } });
    expect(toastWarningMock).toHaveBeenCalledWith(
      "You can upload up to 5 images.",
    );
  });

  it("shows an error and skips createThread when image upload fails", async () => {
    startUploadMock.mockResolvedValue(undefined);

    const { container } = render(<ThreadComposer />);
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["img"], "fail.png", { type: "image/png" });

    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to upload images. Please try again.",
    );
    expect(toastErrorMock).toHaveBeenCalledWith(
      "Failed to upload images. Please try again.",
    );
    expect(createThreadMock).not.toHaveBeenCalled();
  });

  it("allows tagging, removing, and submitting a thread with a joined community", async () => {
    createThreadMock.mockResolvedValue({ success: true });
    const onSuccess = vi.fn();
    const joinedCommunities = [
      { id: "c1", publicId: "devs", name: "Developers" },
      { id: "c2", publicId: "cricket", name: "Indian Cricket Community" },
    ];

    render(
      <ThreadComposer
        joinedCommunities={joinedCommunities}
        onSuccess={onSuccess}
      />,
    );

    const tagButton = screen.getByRole("button", { name: /tag community/i });
    fireEvent.click(tagButton);

    const listbox = screen.getByRole("listbox", {
      name: "Joined communities",
    });
    expect(listbox).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: "Developers" }));

    expect(
      screen.queryByRole("listbox", { name: "Joined communities" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Developers")).toBeInTheDocument();

    // Reopen picker to verify aria-selected styling on selected option, then remove tag
    fireEvent.click(tagButton);
    expect(screen.getByRole("option", { name: "Developers" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Remove community tag" }),
    );
    expect(
      screen.queryByRole("button", { name: "Remove community tag" }),
    ).not.toBeInTheDocument();

    // Select second community and submit
    fireEvent.click(
      screen.getByRole("option", { name: "Indian Cricket Community" }),
    );
    fireEvent.change(screen.getByPlaceholderText("What's happening?"), {
      target: { value: "Match day!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "Match day!",
        media: [],
        communityId: "c2",
      });
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    // Selected community resets after successful post
    expect(
      screen.queryByRole("button", { name: "Remove community tag" }),
    ).not.toBeInTheDocument();
  });

  it("hides the community picker when communityId prop is provided and submits with it", async () => {
    createThreadMock.mockResolvedValue({ success: true });

    render(
      <ThreadComposer
        communityId="c1"
        joinedCommunities={[{ id: "c1", publicId: "devs", name: "Developers" }]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /tag community/i }),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("What's happening?"), {
      target: { value: "Community post" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(createThreadMock).toHaveBeenCalledWith({
        text: "Community post",
        media: [],
        communityId: "c1",
      });
    });
  });

  it("handles quotedThreadId payload and quote-specific success, error, and throw toasts", async () => {
    createThreadMock
      .mockResolvedValueOnce({ success: false, message: "Quote failed." })
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({ success: true });

    render(<ThreadComposer quotedThreadId="thread_99" submitLabel="Quote" />);

    const textarea = screen.getByPlaceholderText("What's happening?");
    fireEvent.change(textarea, { target: { value: "Great point!" } });

    // Failure response
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Quote failed.");
    expect(toastErrorMock).toHaveBeenCalledWith("Unable to create quote.");

    // Thrown error
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to publish your thread. Please try again.",
    );
    expect(toastErrorMock).toHaveBeenLastCalledWith("Unable to create quote.");

    // Success response
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    await waitFor(() => {
      expect(createThreadMock).toHaveBeenLastCalledWith({
        text: "Great point!",
        media: [],
        quotedThreadId: "thread_99",
      });
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Quote created successfully.",
      );
    });
  });
});
