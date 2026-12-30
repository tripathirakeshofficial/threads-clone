import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateContentPreferencesActionMock } = vi.hoisted(() => ({
  updateContentPreferencesActionMock: vi.fn(),
}));

vi.mock("@/lib/actions/settings.actions", () => ({
  updateContentPreferencesAction: updateContentPreferencesActionMock,
}));

import ContentSettingsCard from "@/components/settings/ContentSettingsCard";
import {
  MAX_HIDDEN_WORD_LENGTH,
  MAX_HIDDEN_WORDS,
} from "@/lib/validations/settings";

describe("components/settings/ContentSettingsCard", () => {
  beforeEach(() => {
    updateContentPreferencesActionMock.mockReset();
  });

  it("renders initial feed selection, sensitive media switch, and hidden words", () => {
    const { rerender } = render(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "following",
          hideSensitiveMedia: false,
          hiddenWords: [],
        }}
      />,
    );

    expect(screen.getByRole("button", { name: /following/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /for you/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      screen.getByRole("switch", { name: "Hide sensitive media" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("No hidden words yet.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Clear all" }),
    ).not.toBeInTheDocument();

    rerender(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "for_you",
          hideSensitiveMedia: true,
          hiddenWords: ["spoiler"],
        }}
      />,
    );

    expect(screen.getByRole("button", { name: /for you/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("switch", { name: "Hide sensitive media" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("spoiler")).toBeInTheDocument();
  });

  it("switches default feed and rolls back on failure", async () => {
    updateContentPreferencesActionMock
      .mockResolvedValueOnce({
        success: true,
        message: "Content preferences updated.",
        data: {
          defaultFeed: "following",
          hideSensitiveMedia: false,
          hiddenWords: ["spoiler"],
        },
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Feed update failed.",
      });

    render(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: ["spoiler"],
        }}
      />,
    );

    const followingBtn = screen.getByRole("button", { name: /following/i });
    const forYouBtn = screen.getByRole("button", { name: /for you/i });

    fireEvent.click(followingBtn);
    await waitFor(() => {
      expect(
        screen.getByText("Content preferences updated."),
      ).toBeInTheDocument();
    });
    expect(updateContentPreferencesActionMock).toHaveBeenNthCalledWith(1, {
      defaultFeed: "following",
    });
    expect(followingBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(forYouBtn);
    await waitFor(() => {
      expect(screen.getByText("Feed update failed.")).toBeInTheDocument();
    });
    expect(updateContentPreferencesActionMock).toHaveBeenNthCalledWith(2, {
      defaultFeed: "for_you",
    });
    expect(followingBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles hideSensitiveMedia and rolls back on failure", async () => {
    updateContentPreferencesActionMock.mockResolvedValueOnce({
      success: false,
      message: "Toggle failed.",
    });

    render(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: [],
        }}
      />,
    );

    const toggle = screen.getByRole("switch", { name: "Hide sensitive media" });
    fireEvent.click(toggle);

    await waitFor(() => {
      expect(screen.getByText("Toggle failed.")).toBeInTheDocument();
    });
    expect(updateContentPreferencesActionMock).toHaveBeenNthCalledWith(1, {
      hideSensitiveMedia: true,
    });
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("validates empty, too-long, duplicate, and max hidden words", () => {
    const { rerender } = render(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: ["spoiler"],
        }}
      />,
    );

    const input = screen.getByPlaceholderText("Add a word or phrase...");
    const form = input.closest("form")!;

    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.submit(form);
    expect(
      screen.getByText("Enter a word or phrase to hide."),
    ).toBeInTheDocument();

    fireEvent.change(input, {
      target: { value: "a".repeat(MAX_HIDDEN_WORD_LENGTH + 1) },
    });
    fireEvent.submit(form);
    expect(
      screen.getByText(
        `Hidden word must be ${MAX_HIDDEN_WORD_LENGTH} characters or fewer.`,
      ),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "  SPOILER " } });
    fireEvent.submit(form);
    expect(
      screen.getByText('"spoiler" is already in your hidden words list.'),
    ).toBeInTheDocument();

    const fullList = Array.from(
      { length: MAX_HIDDEN_WORDS },
      (_, idx) => `word${idx}`,
    );
    rerender(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: fullList,
        }}
      />,
    );

    fireEvent.change(input, { target: { value: "overflow" } });
    fireEvent.submit(form);
    expect(
      screen.getByText(
        `You can hide up to ${MAX_HIDDEN_WORDS} words or phrases.`,
      ),
    ).toBeInTheDocument();
    expect(updateContentPreferencesActionMock).not.toHaveBeenCalled();
  });

  it("adds a new hidden word, removes a single word, and clears all", async () => {
    updateContentPreferencesActionMock
      .mockResolvedValueOnce({
        success: true,
        message: "Added.",
        data: {
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: ["spoiler", "leak"],
        },
      })
      .mockResolvedValueOnce({
        success: true,
        message: "Removed.",
        data: {
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: ["leak"],
        },
      })
      .mockResolvedValueOnce({
        success: true,
        message: "Cleared.",
        data: {
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: [],
        },
      });

    render(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: ["spoiler"],
        }}
      />,
    );

    const input = screen.getByPlaceholderText("Add a word or phrase...");
    fireEvent.change(input, { target: { value: "  Leak  " } });
    fireEvent.click(screen.getByRole("button", { name: "Add word" }));

    await waitFor(() => {
      expect(screen.getByText("Added.")).toBeInTheDocument();
      expect(screen.getByText("leak")).toBeInTheDocument();
    });
    expect(updateContentPreferencesActionMock).toHaveBeenNthCalledWith(1, {
      hiddenWords: ["spoiler", "leak"],
    });

    fireEvent.click(screen.getByRole("button", { name: "Remove spoiler" }));
    await waitFor(() => {
      expect(screen.getByText("Removed.")).toBeInTheDocument();
      expect(screen.queryByText("spoiler")).not.toBeInTheDocument();
    });
    expect(updateContentPreferencesActionMock).toHaveBeenNthCalledWith(2, {
      hiddenWords: ["leak"],
    });

    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => {
      expect(screen.getByText("Cleared.")).toBeInTheDocument();
      expect(screen.getByText("No hidden words yet.")).toBeInTheDocument();
    });
    expect(updateContentPreferencesActionMock).toHaveBeenNthCalledWith(3, {
      hiddenWords: [],
    });
  });

  it("rolls back hidden words when removal fails", async () => {
    updateContentPreferencesActionMock.mockResolvedValueOnce({
      success: false,
      message: "Remove failed.",
    });

    render(
      <ContentSettingsCard
        initialPreferences={{
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: ["spoiler"],
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove spoiler" }));
    await waitFor(() => {
      expect(screen.getByText("Remove failed.")).toBeInTheDocument();
    });
    expect(updateContentPreferencesActionMock).toHaveBeenNthCalledWith(1, {
      hiddenWords: [],
    });
    expect(screen.getByText("spoiler")).toBeInTheDocument();
  });
});
