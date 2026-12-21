import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  replaceMock,
  refreshMock,
  onboardUserMock,
  useUploadThingMock,
  startUploadMock,
  mockFile,
} = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
  onboardUserMock: vi.fn(),
  useUploadThingMock: vi.fn(),
  startUploadMock: vi.fn(),
  mockFile: new File(["avatar"], "avatar.png", { type: "image/png" }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

vi.mock("@/lib/actions/user.actions", () => ({
  onboardUser: onboardUserMock,
}));

vi.mock("@/lib/uploadthing", () => ({
  useUploadThing: useUploadThingMock,
}));

vi.mock("@/components/forms/ProfilePhotoField", () => ({
  default: ({
    value,
    disabled,
    onSelectFile,
    onError,
  }: {
    value: string;
    disabled?: boolean;
    onSelectFile: (file: File, previewUrl: string) => void;
    onError: (message: string) => void;
  }) => (
    <div
      data-testid="profile-photo-field"
      data-value={value}
      data-disabled={String(Boolean(disabled))}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onSelectFile(mockFile, "https://cdn.example.com/preview.png")
        }
      >
        Select Photo
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onError("File is too large.")}
      >
        Trigger Photo Error
      </button>
      <button type="button" disabled={disabled} onClick={() => onError("")}>
        Clear Photo Error
      </button>
    </div>
  ),
}));

import AccountProfile from "@/components/forms/AccountProfile";

describe("components/forms/AccountProfile", () => {
  const defaultUser = {
    id: "user_1",
    name: "Alice",
    username: "alice",
    bio: "Building with Next.js.",
    image: "https://img.clerk.com/alice.png",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useUploadThingMock.mockReturnValue({
      startUpload: startUploadMock,
      isUploading: false,
    });
  });

  it("renders initial user values and the provided submit button title", () => {
    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    expect(useUploadThingMock).toHaveBeenCalledWith("media");

    expect(screen.getByTestId("profile-photo-field")).toHaveAttribute(
      "data-value",
      "https://img.clerk.com/alice.png",
    );
    expect(screen.getByLabelText("Name")).toHaveValue("Alice");
    expect(screen.getByLabelText("Username")).toHaveValue("alice");
    expect(screen.getByLabelText("Bio")).toHaveValue("Building with Next.js.");
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("falls back to empty strings when user fields are empty", () => {
    render(
      <AccountProfile
        user={{ id: "user_2", name: "", username: "", bio: "", image: "" }}
        btnTitle="Save"
      />,
    );

    expect(screen.getByTestId("profile-photo-field")).toHaveAttribute(
      "data-value",
      "",
    );
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Username")).toHaveValue("");
    expect(screen.getByLabelText("Bio")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("submits profile updates without uploading when no new file is selected", async () => {
    onboardUserMock.mockResolvedValue({ success: true });

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Alice Dev" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => {
      expect(onboardUserMock).toHaveBeenCalledWith({
        profile_photo: "https://img.clerk.com/alice.png",
        name: "Alice Dev",
        username: "alice",
        bio: "Building with Next.js.",
      });
      expect(replaceMock).toHaveBeenCalledWith("/");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(startUploadMock).not.toHaveBeenCalled();
  });

  it("uploads a newly selected image and saves the returned ufsUrl", async () => {
    startUploadMock.mockResolvedValue([
      { ufsUrl: "https://utfs.io/f/uploaded-avatar.png" },
    ]);
    onboardUserMock.mockResolvedValue({ success: true });

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    fireEvent.click(screen.getByRole("button", { name: "Select Photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => {
      expect(startUploadMock).toHaveBeenCalledWith([mockFile]);
      expect(onboardUserMock).toHaveBeenCalledWith({
        profile_photo: "https://utfs.io/f/uploaded-avatar.png",
        name: "Alice",
        username: "alice",
        bio: "Building with Next.js.",
      });
      expect(replaceMock).toHaveBeenCalledWith("/");
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
  });

  it("shows an error alert and skips saving when image upload returns no URL", async () => {
    startUploadMock.mockResolvedValue([]);

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    fireEvent.click(screen.getByRole("button", { name: "Select Photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Image upload failed. Please try again.",
    );
    expect(onboardUserMock).not.toHaveBeenCalled();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("shows the server action error message when onboardUser returns failure", async () => {
    onboardUserMock.mockResolvedValue({
      success: false,
      message: "Username is already taken.",
    });

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Username is already taken.",
    );
    expect(replaceMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("shows a fallback error message when saving throws an unexpected error", async () => {
    onboardUserMock.mockRejectedValue(new Error("Network failure"));

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong while saving your profile. Please try again.",
    );
    expect(replaceMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("clears selected files on a photo error and keeps them when clearing an error", async () => {
    startUploadMock.mockResolvedValue([
      { ufsUrl: "https://utfs.io/f/uploaded-avatar.png" },
    ]);
    onboardUserMock.mockResolvedValue({ success: true });

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    // Non-empty error clears the selected file
    fireEvent.click(screen.getByRole("button", { name: "Select Photo" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Trigger Photo Error" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("File is too large.");

    fireEvent.click(screen.getByRole("button", { name: "Clear Photo Error" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => {
      expect(onboardUserMock).toHaveBeenCalledTimes(1);
    });
    expect(startUploadMock).not.toHaveBeenCalled();

    // Empty error callback preserves the selected file
    fireEvent.click(screen.getByRole("button", { name: "Select Photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear Photo Error" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => {
      expect(startUploadMock).toHaveBeenCalledWith([mockFile]);
    });
  });

  it("disables fields and shows Uploading image... while uploading", () => {
    useUploadThingMock.mockReturnValue({
      startUpload: startUploadMock,
      isUploading: true,
    });

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    expect(screen.getByTestId("profile-photo-field")).toHaveAttribute(
      "data-disabled",
      "true",
    );
    expect(screen.getByLabelText("Name")).toBeDisabled();
    expect(screen.getByLabelText("Username")).toBeDisabled();
    expect(screen.getByLabelText("Bio")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Uploading image..." }),
    ).toBeDisabled();
  });

  it("disables fields and shows Saving... while form submission is in progress", async () => {
    let resolveOnboard!: (value: { success: boolean }) => void;
    onboardUserMock.mockReturnValue(
      new Promise((resolve) => {
        resolveOnboard = resolve;
      }),
    );

    render(<AccountProfile user={defaultUser} btnTitle="Continue" />);

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByRole("button", { name: "Saving..." }),
    ).toBeDisabled();
    expect(screen.getByTestId("profile-photo-field")).toHaveAttribute(
      "data-disabled",
      "true",
    );
    expect(screen.getByLabelText("Name")).toBeDisabled();
    expect(screen.getByLabelText("Username")).toBeDisabled();
    expect(screen.getByLabelText("Bio")).toBeDisabled();

    await act(async () => {
      resolveOnboard({ success: true });
    });

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/");
    });
  });
});
