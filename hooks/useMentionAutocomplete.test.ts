import { act, renderHook } from "@testing-library/react";
import type { ChangeEvent, KeyboardEvent, SyntheticEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getActiveToken,
  insertToken,
  useMentionAutocomplete,
} from "@/hooks/useMentionAutocomplete";

const makeChangeEvent = (
  value: string,
  selectionStart: number | null = value.length,
) =>
  ({
    target: { value, selectionStart },
  }) as unknown as ChangeEvent<HTMLTextAreaElement>;

const makeSelectEvent = (
  value: string,
  selectionStart: number | null = value.length,
) =>
  ({
    currentTarget: { value, selectionStart },
  }) as unknown as SyntheticEvent<HTMLTextAreaElement>;

const makeKeyEvent = (key: string) => {
  const preventDefault = vi.fn();
  return {
    event: {
      key,
      preventDefault,
    } as unknown as KeyboardEvent<HTMLTextAreaElement>,
    preventDefault,
  };
};

const makeUserSearchResponse = (
  results: {
    type: "usernames" | "people";
    name: string;
    username: string;
    image: string;
  }[],
) => ({
  tab: "usernames",
  results,
  total: results.length,
  page: 1,
  limit: 10,
  totalPages: 1,
  counts: { people: 0, usernames: results.length, threads: 0 },
});

describe("hooks/useMentionAutocomplete", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let rafCallbacks: FrameRequestCallback[];

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    rafCallbacks = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("getActiveToken", () => {
    it("detects valid @mention and #hashtag tokens at the caret", () => {
      expect(getActiveToken("@Ali", 4)).toEqual({
        trigger: "@",
        query: "ali",
        startIndex: 0,
        endIndex: 4,
      });

      expect(getActiveToken("Hello (#NextJS)", 14)).toEqual({
        trigger: "#",
        query: "nextjs",
        startIndex: 7,
        endIndex: 14,
      });
    });

    it("returns null for invalid cursor positions, mid-word carets, URLs, emails, or short tokens", () => {
      expect(getActiveToken("@alice", -1)).toBeNull();
      expect(getActiveToken("@alice", 99)).toBeNull();
      expect(getActiveToken("@alice", 4)).toBeNull();
      expect(getActiveToken("@ab", 3)).toBeNull();
      expect(getActiveToken("#ab", 3)).toBeNull();
      expect(getActiveToken("test@alice", 10)).toBeNull();
      expect(getActiveToken("@@alice", 7)).toBeNull();
      expect(getActiveToken("##nextjs", 8)).toBeNull();
      expect(getActiveToken("https://example.com/@alice", 26)).toBeNull();
      expect(getActiveToken("http://example.com/#nextjs", 26)).toBeNull();
    });
  });

  describe("insertToken", () => {
    it("inserts with a trailing space when not followed by whitespace, and omits it when followed by whitespace", () => {
      expect(
        insertToken(
          "Hi @ali",
          { trigger: "@", query: "ali", startIndex: 3, endIndex: 7 },
          "alice",
        ),
      ).toEqual({
        text: "Hi @alice ",
        cursorPosition: 10,
      });

      expect(
        insertToken(
          "Hi #nex world",
          { trigger: "#", query: "nex", startIndex: 3, endIndex: 7 },
          "nextjs",
        ),
      ).toEqual({
        text: "Hi #nextjs world",
        cursorPosition: 10,
      });
    });

    it("returns null when inserting would exceed maxLength", () => {
      expect(
        insertToken(
          "Hi @ali",
          { trigger: "@", query: "ali", startIndex: 3, endIndex: 7 },
          "alice_long_handle",
          10,
        ),
      ).toBeNull();
    });
  });

  it("fetches @mention suggestions, supports keyboard navigation, and inserts with cursor restoration", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () =>
        makeUserSearchResponse([
          { type: "people", name: "Ignored", username: "ignored", image: "" },
          ...Array.from({ length: 6 }, (_, i) => ({
            type: "usernames" as const,
            name: `Alice ${i}`,
            username: `alice_${i}`,
            image: "",
          })),
        ]),
    });

    const onChange = vi.fn();
    const focus = vi.fn();
    const setSelectionRange = vi.fn();
    const textareaRef = {
      current: { focus, setSelectionRange } as unknown as HTMLTextAreaElement,
    };

    const { result, rerender } = renderHook(
      ({ text, disabled }: { text: string; disabled?: boolean }) =>
        useMentionAutocomplete({ text, onChange, textareaRef, disabled }),
      { initialProps: { text: "", disabled: false } },
    );

    act(() => {
      result.current.handleTextChange(makeChangeEvent("Hello @ali"));
    });
    rerender({ text: "Hello @ali", disabled: false });

    expect(result.current.isOpen).toBe(true);
    expect(result.current.query).toBe("@ali");
    expect(result.current.isLoading).toBe(true);

    // ArrowDown while loading is ignored.
    const loadingKey = makeKeyEvent("ArrowDown");
    act(() => {
      result.current.handleKeyDown(loadingKey.event);
    });
    expect(loadingKey.preventDefault).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/users/search?q=ali&tab=usernames",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(result.current.isLoading).toBe(false);
    expect(result.current.suggestions).toHaveLength(5);
    expect(result.current.activeIndex).toBe(0);
    expect(result.current.activeDescendantId).toBe(
      `${result.current.listboxId}-option-0`,
    );

    // ArrowUp wraps to last item (4), ArrowDown wraps back to 0, then ArrowDown moves to 1.
    act(() => {
      result.current.handleKeyDown(makeKeyEvent("ArrowUp").event);
    });
    expect(result.current.activeIndex).toBe(4);

    act(() => {
      result.current.handleKeyDown(makeKeyEvent("ArrowDown").event);
      result.current.handleKeyDown(makeKeyEvent("ArrowDown").event);
    });
    expect(result.current.activeIndex).toBe(1);

    const tabKey = makeKeyEvent("Tab");
    act(() => {
      result.current.handleKeyDown(tabKey.event);
    });

    expect(tabKey.preventDefault).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith("Hello @alice_1 ");
    expect(result.current.isOpen).toBe(false);

    // Run scheduled requestAnimationFrame to restore focus and caret.
    act(() => {
      rafCallbacks.at(-1)?.(0);
    });
    expect(focus).toHaveBeenCalledTimes(1);
    expect(setSelectionRange).toHaveBeenCalledWith(15, 15);
  });

  it("fetches #hashtag suggestions and selects via Enter", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        hashtags: [
          { tag: "nextjs", count: 8 },
          { tag: "nextauth", count: 2 },
        ],
      }),
    });

    const onChange = vi.fn();
    const textareaRef = { current: null };

    const { result, rerender } = renderHook(
      ({ text }: { text: string }) =>
        useMentionAutocomplete({ text, onChange, textareaRef }),
      { initialProps: { text: "" } },
    );

    act(() => {
      result.current.handleTextChange(makeChangeEvent("Building #nex"));
    });
    rerender({ text: "Building #nex" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/hashtags/search?q=nex",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(result.current.query).toBe("#nex");
    expect(result.current.suggestions).toEqual([
      { type: "hashtag", tag: "nextjs", count: 8 },
      { type: "hashtag", tag: "nextauth", count: 2 },
    ]);

    const enterKey = makeKeyEvent("Enter");
    act(() => {
      result.current.handleKeyDown(enterKey.event);
    });

    expect(enterKey.preventDefault).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith("Building #nextjs ");

    // Safely handles null textareaRef in RAF.
    act(() => {
      rafCallbacks.at(-1)?.(0);
    });
  });

  it("dismisses with Escape, closes on blur/disable, and handles maxLength overflow", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () =>
        makeUserSearchResponse([
          {
            type: "usernames",
            name: "Alice",
            username: "alice_long",
            image: "",
          },
        ]),
    });

    const onChange = vi.fn();
    const textareaRef = { current: null };

    const { result, rerender, unmount } = renderHook(
      ({
        text,
        disabled,
        maxLength,
      }: {
        text: string;
        disabled?: boolean;
        maxLength?: number;
      }) =>
        useMentionAutocomplete({
          text,
          onChange,
          textareaRef,
          disabled,
          maxLength,
        }),
      { initialProps: { text: "", disabled: false, maxLength: 12 } },
    );

    // No-op when closed or without active token.
    act(() => {
      result.current.selectSuggestion("alice");
      result.current.handleKeyDown(makeKeyEvent("Escape").event);
    });

    act(() => {
      result.current.handleSelect(makeSelectEvent("Hi @ali", 7));
    });
    rerender({ text: "Hi @ali", disabled: false, maxLength: 12 });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    // Overflowing maxLength surfaces an inline error without calling onChange.
    act(() => {
      result.current.selectSuggestion("alice_long");
    });
    expect(result.current.error).toBe(
      "Adding @alice_long exceeds the 12-character limit.",
    );
    expect(onChange).not.toHaveBeenCalled();

    // Escape dismisses current token key.
    const escKey = makeKeyEvent("Escape");
    act(() => {
      result.current.handleKeyDown(escKey.event);
    });
    expect(escKey.preventDefault).toHaveBeenCalledTimes(1);
    expect(result.current.isOpen).toBe(false);

    // Blur and null selectionStart close active token cleanly.
    act(() => {
      result.current.handleSelect(makeSelectEvent("Hi @bob", 7));
    });
    rerender({ text: "Hi @bob", disabled: false, maxLength: 12 });
    expect(result.current.isOpen).toBe(true);

    act(() => {
      result.current.handleBlur();
    });
    expect(result.current.isOpen).toBe(false);

    act(() => {
      result.current.handleSelect(makeSelectEvent("Hi @bob", null));
    });
    expect(result.current.isOpen).toBe(false);

    // Disabled clears state and cancels any pending RAF on unmount.
    rerender({ text: "Hi @bob", disabled: true, maxLength: 500 });
    act(() => {
      result.current.handleSelect(makeSelectEvent("Hi @bob", 7));
    });
    expect(result.current.isOpen).toBe(false);

    unmount();
  });

  it("handles server errors, non-JSON/invalid payloads, rejections, and aborts for both @ and #", async () => {
    const onChange = vi.fn();
    const textareaRef = { current: null };

    const { result, rerender } = renderHook(
      ({ text }: { text: string }) =>
        useMentionAutocomplete({ text, onChange, textareaRef }),
      { initialProps: { text: "" } },
    );

    // 1. Mention API error with message
    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: "Rate limited." }),
    });
    act(() => {
      result.current.handleTextChange(makeChangeEvent("@err1"));
    });
    rerender({ text: "@err1" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("Rate limited.");

    // 2. Mention non-JSON 500 fallback
    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => {
        throw new Error("invalid json");
      },
    });
    act(() => {
      result.current.handleTextChange(makeChangeEvent("@err2"));
    });
    rerender({ text: "@err2" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("Unable to load user suggestions.");

    // 3. Mention invalid payload shape
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ bad: true }),
    });
    act(() => {
      result.current.handleTextChange(makeChangeEvent("@err3"));
    });
    rerender({ text: "@err3" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("Received an invalid search response.");

    // 4. Hashtag non-JSON 500 fallback
    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => {
        throw new Error("invalid json");
      },
    });
    act(() => {
      result.current.handleTextChange(makeChangeEvent("#err1"));
    });
    rerender({ text: "#err1" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("Unable to load hashtag suggestions.");

    // 5. Hashtag invalid payload shape
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ hashtags: [{ tag: 123 }] }),
    });
    act(() => {
      result.current.handleTextChange(makeChangeEvent("#err2"));
    });
    rerender({ text: "#err2" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("Received an invalid hashtag response.");

    // 6. Non-Error rejection for hashtag and mention
    fetchMock.mockRejectedValueOnce("offline");
    act(() => {
      result.current.handleTextChange(makeChangeEvent("#err3"));
    });
    rerender({ text: "#err3" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("Unable to load hashtag suggestions.");

    fetchMock.mockRejectedValueOnce("offline");
    act(() => {
      result.current.handleTextChange(makeChangeEvent("@err4"));
    });
    rerender({ text: "@err4" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("Unable to load user suggestions.");

    // 7. AbortError is ignored cleanly
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    fetchMock.mockRejectedValueOnce(abortError);
    act(() => {
      result.current.handleTextChange(makeChangeEvent("@err5"));
    });
    rerender({ text: "@err5" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(result.current.error).toBe("");
  });
});
