import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  refreshMock,
  toastSuccessMock,
  toastErrorMock,
  createCommunityMock,
  updateCommunityMock,
  useUploadThingMock,
  startUploadMock,
  mockFile,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  createCommunityMock: vi.fn(),
  updateCommunityMock: vi.fn(),
  useUploadThingMock: vi.fn(),
  startUploadMock: vi.fn(),
  mockFile: new File(["banner"], "banner.png", { type: "image/png" }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

vi.mock("@/lib/actions/community.actions", () => ({
  createCommunity: createCommunityMock,
  updateCommunity: updateCommunityMock,
}));

vi.mock("@/lib/uploadthing", () => ({
  useUploadThing: useUploadThingMock,
}));

vi.mock("@/components/forms/CommunityImageField", () => ({
  default: ({
    previewImage,
    disabled,
    onSelectFile,
    onRemoveImage,
  }: {
    previewImage: string;
    disabled?: boolean;
    onSelectFile: (file: File, previewUrl: string) => void;
    onRemoveImage: () => void;
  }) => (
    <div
      data-testid="community-image-field"
      data-preview={previewImage}
      data-disabled={String(Boolean(disabled))}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onSelectFile(mockFile, "https://cdn.example.com/preview.png")
        }
      >
        Select Image
      </button>
      <button type="button" disabled={disabled} onClick={onRemoveImage}>
        Remove Image
      </button>
    </div>
  ),
}));

vi.mock("@/components/forms/CommunityVisibilityField", () => ({
  default: ({
    name,
    value,
    disabled,
    onChange,
  }: {
    name: string;
    value: "public" | "private";
    disabled?: boolean;
    onChange: (value: "public" | "private") => void;
  }) => (
    <div
      data-testid="community-visibility-field"
      data-name={name}
      data-value={value}
      data-disabled={String(Boolean(disabled))}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange("private")}
      >
        Set Private
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange("public")}
      >
        Set Public
      </button>
    </div>
  ),
}));

import CommunityForm from "@/components/forms/CommunityForm";

describe("components/forms/CommunityForm", () => {
  const existingCommunity = {
    publicId: "comm_123",
    name: "Next.js Builders",
    description: "Sharing App Router patterns, tips, and architecture reviews.",
    image: "https://cdn.example.com/community.png",
    rules: ["Be respectful", "No spam"],
    visibility: "private" as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useUploadThingMock.mockReturnValue({
      startUpload: startUploadMock,
      isUploading: false,
    });
  });

  it("renders empty defaults in create mode", () => {
    render(<CommunityForm />);

    expect(useUploadThingMock).toHaveBeenCalledWith("media");

    expect(screen.getByLabelText("Community Name")).toHaveValue("");
    expect(screen.getByLabelText("Description")).toHaveValue("");
    expect(screen.getByLabelText("Community Rules")).toHaveValue("");
    expect(screen.getByTestId("community-image-field")).toHaveAttribute(
      "data-preview",
      "",
    );
    expect(screen.getByTestId("community-visibility-field")).toHaveAttribute(
      "data-value",
      "public",
    );
    expect(
      screen.getByText(
        "Maximum 10 rules. Each rule can contain up to 300 characters.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create Community" }),
    ).toBeEnabled();
  });

  it("pre-populates existing values in edit mode", () => {
    render(<CommunityForm community={existingCommunity} />);

    expect(screen.getByLabelText("Community Name")).toHaveValue(
      "Next.js Builders",
    );
    expect(screen.getByLabelText("Description")).toHaveValue(
      existingCommunity.description,
    );
    expect(screen.getByLabelText("Community Rules")).toHaveValue(
      "Be respectful\nNo spam",
    );
    expect(screen.getByTestId("community-image-field")).toHaveAttribute(
      "data-preview",
      "https://cdn.example.com/community.png",
    );
    expect(screen.getByTestId("community-visibility-field")).toHaveAttribute(
      "data-value",
      "private",
    );
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
  });

  it("creates a community without uploading, preserves raw rules text, and trims rules on submit", async () => {
    createCommunityMock.mockResolvedValue({
      success: true,
      message: "Community created.",
      data: { publicId: "comm_new" },
    });

    render(<CommunityForm />);

    fireEvent.change(screen.getByLabelText("Community Name"), {
      target: { value: "TypeScript Guild" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: {
        value: "A space for discussing strict TypeScript patterns and tooling.",
      },
    });

    const rawRules = "  Be respectful  \n\nNo spam\n";
    const rulesInput = screen.getByLabelText("Community Rules");
    fireEvent.change(rulesInput, { target: { value: rawRules } });
    expect(rulesInput).toHaveValue(rawRules);

    fireEvent.click(screen.getByRole("button", { name: "Set Private" }));
    fireEvent.click(screen.getByRole("button", { name: "Create Community" }));

    await waitFor(() => {
      expect(createCommunityMock).toHaveBeenCalledWith({
        name: "TypeScript Guild",
        description:
          "A space for discussing strict TypeScript patterns and tooling.",
        image: "",
        rules: ["Be respectful", "No spam"],
        visibility: "private",
      });
      expect(toastSuccessMock).toHaveBeenCalledWith("Community created.");
      expect(pushMock).toHaveBeenCalledWith("/communities/comm_new");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(startUploadMock).not.toHaveBeenCalled();
    expect(updateCommunityMock).not.toHaveBeenCalled();
  });

  it("updates an existing community in edit mode", async () => {
    updateCommunityMock.mockResolvedValue({
      success: true,
      message: "Community updated.",
      data: { publicId: "comm_123" },
    });

    render(<CommunityForm community={existingCommunity} />);

    fireEvent.change(screen.getByLabelText("Community Name"), {
      target: { value: "Next.js Architects" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(updateCommunityMock).toHaveBeenCalledWith("comm_123", {
        name: "Next.js Architects",
        description: existingCommunity.description,
        image: existingCommunity.image,
        rules: ["Be respectful", "No spam"],
        visibility: "private",
      });
      expect(toastSuccessMock).toHaveBeenCalledWith("Community updated.");
      expect(pushMock).toHaveBeenCalledWith("/communities/comm_123");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(createCommunityMock).not.toHaveBeenCalled();
    expect(startUploadMock).not.toHaveBeenCalled();
  });

  it("uploads a newly selected image and submits its ufsUrl", async () => {
    startUploadMock.mockResolvedValue([
      { ufsUrl: "https://utfs.io/f/community-banner.png" },
    ]);
    createCommunityMock.mockResolvedValue({
      success: true,
      message: "Community created.",
      data: { publicId: "comm_img" },
    });

    render(<CommunityForm />);

    fireEvent.change(screen.getByLabelText("Community Name"), {
      target: { value: "Design Systems" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: {
        value: "Component libraries, tokens, and accessibility best practices.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Select Image" }));

    expect(screen.getByTestId("community-image-field")).toHaveAttribute(
      "data-preview",
      "https://cdn.example.com/preview.png",
    );

    fireEvent.click(screen.getByRole("button", { name: "Create Community" }));

    await waitFor(() => {
      expect(startUploadMock).toHaveBeenCalledWith([mockFile]);
      expect(createCommunityMock).toHaveBeenCalledWith(
        expect.objectContaining({
          image: "https://utfs.io/f/community-banner.png",
        }),
      );
      expect(pushMock).toHaveBeenCalledWith("/communities/comm_img");
    });
  });

  it("clears both preview, selected file, and form image when Remove Image is clicked", async () => {
    updateCommunityMock.mockResolvedValue({
      success: true,
      message: "Community updated.",
      data: { publicId: "comm_123" },
    });

    render(<CommunityForm community={existingCommunity} />);

    fireEvent.click(screen.getByRole("button", { name: "Select Image" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Image" }));

    expect(screen.getByTestId("community-image-field")).toHaveAttribute(
      "data-preview",
      "",
    );

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(updateCommunityMock).toHaveBeenCalledWith(
        "comm_123",
        expect.objectContaining({ image: "" }),
      );
    });
    expect(startUploadMock).not.toHaveBeenCalled();
  });

  it("shows an error toast and aborts submission when image upload returns no files", async () => {
    startUploadMock.mockResolvedValue([]);

    render(<CommunityForm community={existingCommunity} />);

    fireEvent.click(screen.getByRole("button", { name: "Select Image" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Image upload failed. Please try again.",
      );
    });
    expect(updateCommunityMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("shows an error toast and does not navigate when the server action fails", async () => {
    createCommunityMock.mockResolvedValue({
      success: false,
      message: "Community name already exists.",
    });

    render(<CommunityForm />);

    fireEvent.change(screen.getByLabelText("Community Name"), {
      target: { value: "Existing Name" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: {
        value: "A description that passes client-side schema validation.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Community" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Community name already exists.",
      );
    });
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("shows a fallback error toast when saving throws an unexpected error", async () => {
    updateCommunityMock.mockRejectedValue(new Error("Network error"));

    render(<CommunityForm community={existingCommunity} />);

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "Something went wrong. Please try again.",
      );
    });
    expect(pushMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("disables all fields and shows Uploading image... while uploading", () => {
    useUploadThingMock.mockReturnValue({
      startUpload: startUploadMock,
      isUploading: true,
    });

    render(<CommunityForm community={existingCommunity} />);

    expect(screen.getByLabelText("Community Name")).toBeDisabled();
    expect(screen.getByLabelText("Description")).toBeDisabled();
    expect(screen.getByLabelText("Community Rules")).toBeDisabled();
    expect(screen.getByTestId("community-image-field")).toHaveAttribute(
      "data-disabled",
      "true",
    );
    expect(screen.getByTestId("community-visibility-field")).toHaveAttribute(
      "data-disabled",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Uploading image..." }),
    ).toBeDisabled();
  });

  it("disables all fields and shows Saving... while form submission is pending", async () => {
    let resolveUpdate!: (value: {
      success: boolean;
      message: string;
      data: { publicId: string };
    }) => void;
    updateCommunityMock.mockReturnValue(
      new Promise((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    render(<CommunityForm community={existingCommunity} />);

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(
      await screen.findByRole("button", { name: "Saving..." }),
    ).toBeDisabled();
    expect(screen.getByLabelText("Community Name")).toBeDisabled();
    expect(screen.getByLabelText("Description")).toBeDisabled();
    expect(screen.getByLabelText("Community Rules")).toBeDisabled();
    expect(screen.getByTestId("community-image-field")).toHaveAttribute(
      "data-disabled",
      "true",
    );
    expect(screen.getByTestId("community-visibility-field")).toHaveAttribute(
      "data-disabled",
      "true",
    );

    await act(async () => {
      resolveUpdate({
        success: true,
        message: "Community updated.",
        data: { publicId: "comm_123" },
      });
    });

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/communities/comm_123");
    });
  });
});
