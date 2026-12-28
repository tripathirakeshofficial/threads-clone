// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateContentPreferencesActionMock } = vi.hoisted(() => ({
  updateContentPreferencesActionMock: vi.fn(),
}));

vi.mock("@/lib/actions/settings.actions", () => ({
  updateContentPreferencesAction: updateContentPreferencesActionMock,
}));

import ContentSettingsCard from "@/components/settings/ContentSettingsCard";
import type { ContentPreferencesState } from "@/database/actions/settings.actions";

const BASE_PREFS: ContentPreferencesState = {
  defaultFeed: "for_you",
  hideSensitiveMedia: false,
  hiddenWords: ["spoiler"],
};

describe("components/settings/ContentSettingsCard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("renders initial feed selection, sensitive media switch, and hidden words", () => {
    render(<ContentSettingsCard initialPreferences={BASE_PREFS} />);

    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("spoiler")).toBeInTheDocument();
  });

  it("switches default feed and rolls back on failure", async () => {
    updateContentPreferencesActionMock
      .mockResolvedValueOnce({
        success: true,
        data: { ...BASE_PREFS, defaultFeed: "following" },
        message: "Content preferences updated.",
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Feed update failed.",
      });

    render(<ContentSettingsCard initialPreferences={BASE_PREFS} />);

    const forYouBtn = screen.getByRole("button", { name: /for you/i });
    const followingBtn = screen.getByRole("button", { name: /following/i });

    fireEvent.click(followingBtn);
    await waitFor(() => {
      expect(updateContentPreferencesActionMock).toHaveBeenCalledWith({
        defaultFeed: "following",
      });
    });
    await waitFor(() => {
      expect(followingBtn).toHaveAttribute("aria-pressed", "true");
    });

    fireEvent.click(forYouBtn);
    await waitFor(() => {
      expect(screen.getByText("Feed update failed.")).toBeInTheDocument();
    });
    expect(followingBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles hideSensitiveMedia and rolls back on failure", async () => {
    updateContentPreferencesActionMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to update content preferences right now.",
    });

    render(<ContentSettingsCard initialPreferences={BASE_PREFS} />);

    const mediaSwitch = screen.getByRole("switch");
    fireEvent.click(mediaSwitch);

    await waitFor(() => {
      expect(
        screen.getByText("Unable to update content preferences right now."),
      ).toBeInTheDocument();
    });

    expect(mediaSwitch).toHaveAttribute("aria-checked", "false");
  });

  it("adds a new hidden word, blocks duplicates, removes a single word, and clears all", async () => {
    updateContentPreferencesActionMock
      .mockResolvedValueOnce({
        success: true,
        data: { ...BASE_PREFS, hiddenWords: ["spoiler", "crypto"] },
        message: "Content preferences updated.",
      })
      .mockResolvedValueOnce({
        success: true,
        data: { ...BASE_PREFS, hiddenWords: ["crypto"] },
        message: "Content preferences updated.",
      })
      .mockResolvedValueOnce({
        success: true,
        data: { ...BASE_PREFS, hiddenWords: [] },
        message: "Content preferences updated.",
      });

    render(<ContentSettingsCard initialPreferences={BASE_PREFS} />);

    const input = screen.getByRole("textbox");
    const addButton = screen.getByRole("button", { name: /^add word$/i });

    // Duplicate guard (case-insensitive)
    fireEvent.change(input, { target: { value: "SPOILER" } });
    fireEvent.click(addButton);
    expect(updateContentPreferencesActionMock).not.toHaveBeenCalled();

    // Add valid word
    fireEvent.change(input, { target: { value: "  Crypto  " } });
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(updateContentPreferencesActionMock).toHaveBeenCalledWith({
        hiddenWords: ["spoiler", "crypto"],
      });
    });

    await waitFor(() => {
      expect(screen.getByText("crypto")).toBeInTheDocument();
    });

    // Remove single word
    const removeSpoilerButton = screen.getByRole("button", {
      name: /remove spoiler/i,
    });
    await waitFor(() => {
      expect(removeSpoilerButton).not.toBeDisabled();
    });
    fireEvent.click(removeSpoilerButton);

    await waitFor(() => {
      expect(updateContentPreferencesActionMock).toHaveBeenCalledWith({
        hiddenWords: ["crypto"],
      });
    });

    // Clear all
    const clearAllButton = screen.getByRole("button", { name: /clear all/i });
    await waitFor(() => {
      expect(clearAllButton).not.toBeDisabled();
    });
    fireEvent.click(clearAllButton);

    await waitFor(() => {
      expect(updateContentPreferencesActionMock).toHaveBeenCalledWith({
        hiddenWords: [],
      });
    });
  });

  it("rolls back hidden words when removal fails", async () => {
    updateContentPreferencesActionMock.mockResolvedValueOnce({
      success: false,
      message: "Remove failed.",
    });

    render(<ContentSettingsCard initialPreferences={BASE_PREFS} />);

    fireEvent.click(screen.getByRole("button", { name: /remove spoiler/i }));

    await waitFor(() => {
      expect(screen.getByText("Remove failed.")).toBeInTheDocument();
    });
    expect(screen.getByText("spoiler")).toBeInTheDocument();
  });
});
