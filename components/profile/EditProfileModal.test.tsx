import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  replaceMock,
  refreshMock,
  startUploadMock,
  checkUsernameAvailabilityMock,
  updateCurrentUserProfileMock,
  uploadState,
} = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
  startUploadMock: vi.fn(),
  checkUsernameAvailabilityMock: vi.fn(),
  updateCurrentUserProfileMock: vi.fn(),
  uploadState: { isUploading: false },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

vi.mock("@/lib/uploadthing", () => ({
  useUploadThing: () => ({
    startUpload: startUploadMock,
    isUploading: uploadState.isUploading,
  }),
}));

vi.mock("@/lib/actions/user.actions", () => ({
  checkUsernameAvailability: checkUsernameAvailabilityMock,
  updateCurrentUserProfile: updateCurrentUserProfileMock,
}));

vi.mock("@/components/forms/ProfilePhotoField", () => ({
  default: ({
    onSelectFile,
    onError,
  }: {
    onSelectFile: (file: File, previewUrl: string) => void;
    onError: (message: string) => void;
  }) => (
    <div data-testid="profile-photo-field">
      <button
        type="button"
        onClick={() =>
          onSelectFile(
            new File(["avatar"], "avatar.png", { type: "image/png" }),
            "blob:preview-avatar",
          )
        }
      >
        Pick photo
      </button>
      <button type="button" onClick={() => onError("File too large.")}>
        Trigger photo error
      </button>
    </div>
  ),
}));

import EditProfileModal from "@/components/profile/EditProfileModal";

const baseUser = {
  name: "Alice Doe",
  username: "alice_dev",
  bio: "Initial bio",
  image: "https://img.clerk.com/alice.png",
};

describe("components/profile/EditProfileModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    uploadState.isUploading = false;
  });

  it("opens and closes via Escape, Cancel, close button, and backdrop click", () => {
    render(<EditProfileModal user={baseUser} />);

    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    expect(
      screen.getByRole("dialog", { name: "Edit profile" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();

    // Escape closes
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Edit profile" }),
    ).not.toBeInTheDocument();

    // Cancel closes
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("dialog", { name: "Edit profile" }),
    ).not.toBeInTheDocument();

    // Close X button closes
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(
      screen.queryByRole("dialog", { name: "Edit profile" }),
    ).not.toBeInTheDocument();

    // Backdrop click closes
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.click(screen.getByRole("dialog", { name: "Edit profile" }));
    expect(
      screen.queryByRole("dialog", { name: "Edit profile" }),
    ).not.toBeInTheDocument();
  });

  it("validates username format and handles taken, unchanged, and available server responses", async () => {
    checkUsernameAvailabilityMock
      .mockResolvedValueOnce({
        available: false,
        status: "taken",
        message: "This username is already taken.",
      })
      .mockResolvedValueOnce({
        available: true,
        status: "unchanged",
        message: "",
      })
      .mockResolvedValueOnce({
        available: true,
        status: "available",
        message: "Username is available.",
      });

    render(<EditProfileModal user={baseUser} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));

    const usernameInput = screen.getByLabelText("Username");

    // Invalid format
    fireEvent.change(usernameInput, { target: { value: "a!" } });
    expect(
      screen.getByText(
        "3–30 characters using only letters, numbers, and underscores.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();

    // Taken username
    fireEvent.change(usernameInput, { target: { value: "taken_user" } });
    await waitFor(
      () => {
        expect(
          screen.getByText("This username is already taken."),
        ).toBeInTheDocument();
      },
      { timeout: 1500 },
    );
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();

    // Server returns unchanged
    fireEvent.change(usernameInput, { target: { value: "same_user" } });
    await waitFor(
      () => {
        expect(checkUsernameAvailabilityMock).toHaveBeenCalledTimes(2);
      },
      { timeout: 1500 },
    );

    // Available username
    fireEvent.change(usernameInput, { target: { value: "fresh_user" } });
    await waitFor(
      () => {
        expect(screen.getByText("Username is available.")).toBeInTheDocument();
      },
      { timeout: 1500 },
    );
    expect(screen.getByRole("button", { name: "Done" })).toBeEnabled();
  });

  it("updates bio without uploading and handles unexpected thrown errors", async () => {
    updateCurrentUserProfileMock
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        success: true,
        username: "alice_dev",
        message: "Profile updated successfully.",
      });

    render(<EditProfileModal user={baseUser} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));

    fireEvent.change(screen.getByLabelText("Bio"), {
      target: { value: "Updated bio" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Something went wrong while updating your profile. Please try again.",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(replaceMock).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("dialog", { name: "Edit profile" }),
    ).not.toBeInTheDocument();
  });

  it("uploads a new photo, redirects via router.replace on username change, and shows Uploading state", async () => {
    startUploadMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ufsUrl: "https://abc.ufs.sh/f/new-avatar" }])
      .mockResolvedValueOnce([{ ufsUrl: "https://abc.ufs.sh/f/new-avatar" }]);

    checkUsernameAvailabilityMock.mockResolvedValue({
      available: true,
      status: "available",
      message: "Username is available.",
    });

    updateCurrentUserProfileMock
      .mockResolvedValueOnce({
        success: false,
        message: "This username is already taken.",
      })
      .mockResolvedValueOnce({
        success: true,
        username: "alice_new",
        message: "Profile updated successfully.",
      });

    render(<EditProfileModal user={baseUser} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Trigger photo error" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("File too large.");

    fireEvent.click(screen.getByRole("button", { name: "Pick photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Image upload failed. Please try again.",
      );
    });

    fireEvent.change(screen.getByLabelText("Username"), {
      target: { value: "alice_new" },
    });
    await waitFor(
      () => {
        expect(screen.getByText("Username is available.")).toBeInTheDocument();
      },
      { timeout: 1500 },
    );

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This username is already taken.",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/@alice_new");
    });
  });

  it("shows Uploading... label when upload is in progress", () => {
    uploadState.isUploading = true;
    render(<EditProfileModal user={baseUser} />);

    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    expect(screen.getByRole("button", { name: "Uploading..." })).toBeDisabled();
  });
});
