import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";

import {
  isRecord,
  isSearchResponse,
  type SearchUser,
} from "@/lib/validations/search";

export const MIN_MENTION_QUERY_LENGTH = 3;
export const MAX_MENTION_QUERY_LENGTH = 30;
export const MIN_HASHTAG_QUERY_LENGTH = 3;
export const MAX_HASHTAG_QUERY_LENGTH = 50;
export const MAX_AUTOCOMPLETE_SUGGESTIONS = 5;
export const DEFAULT_MAX_TEXT_LENGTH = 500;
const AUTOCOMPLETE_DEBOUNCE_MS = 250;

// Require non-word prefixes before '@' and '#' and match the token validation bounds.
const ACTIVE_MENTION_PATTERN = /(?:^|[^a-zA-Z0-9_@])@([a-zA-Z0-9_]{3,30})$/;
const ACTIVE_HASHTAG_PATTERN = /(?:^|[^a-zA-Z0-9_#])#([a-zA-Z0-9_]{3,50})$/;

export type AutocompleteTrigger = "@" | "#";

export interface ActiveToken {
  trigger: AutocompleteTrigger;
  query: string;
  startIndex: number;
  endIndex: number;
}

export interface HashtagSuggestion {
  tag: string;
  count: number;
}

export type AutocompleteSuggestion =
  | ({ type: "mention" } & SearchUser)
  | ({ type: "hashtag" } & HashtagSuggestion);

export interface InsertedTokenResult {
  text: string;
  cursorPosition: number;
}

const isHashtagSuggestion = (value: unknown): value is HashtagSuggestion =>
  isRecord(value) &&
  typeof value.tag === "string" &&
  typeof value.count === "number" &&
  Number.isSafeInteger(value.count) &&
  value.count >= 0;

const isHashtagSuggestionsResponse = (
  value: unknown,
): value is { hashtags: HashtagSuggestion[] } =>
  isRecord(value) &&
  Array.isArray(value.hashtags) &&
  value.hashtags.every(isHashtagSuggestion);

// Detect an active @mention or #hashtag token immediately before the caret.
export const getActiveToken = (
  text: string,
  cursorPosition: number,
): ActiveToken | null => {
  if (cursorPosition < 0 || cursorPosition > text.length) {
    return null;
  }

  // Avoid treating the prefix of an existing word, handle, or tag as a new token.
  if (
    cursorPosition < text.length &&
    /[a-zA-Z0-9_]/.test(text[cursorPosition])
  ) {
    return null;
  }

  const beforeCursor = text.slice(0, cursorPosition);
  const currentWord = beforeCursor.split(/\s/).at(-1) ?? "";

  // Do not trigger suggestions inside URLs such as https://example.com/@alice#top.
  if (/^https?:\/\//i.test(currentWord)) {
    return null;
  }

  const mentionMatch = beforeCursor.match(ACTIVE_MENTION_PATTERN);

  if (mentionMatch) {
    const query = mentionMatch[1];

    return {
      trigger: "@",
      query: query.toLowerCase(),
      startIndex: cursorPosition - query.length - 1,
      endIndex: cursorPosition,
    };
  }

  const hashtagMatch = beforeCursor.match(ACTIVE_HASHTAG_PATTERN);

  if (hashtagMatch) {
    const query = hashtagMatch[1];

    return {
      trigger: "#",
      query: query.toLowerCase(),
      startIndex: cursorPosition - query.length - 1,
      endIndex: cursorPosition,
    };
  }

  return null;
};

// Replace the active @mention or #hashtag token (adding a trailing space when needed).
export const insertToken = (
  text: string,
  token: ActiveToken,
  value: string,
  maxLength = DEFAULT_MAX_TEXT_LENGTH,
): InsertedTokenResult | null => {
  const before = text.slice(0, token.startIndex);
  const after = text.slice(token.endIndex);
  const needsTrailingSpace = !/^\s/.test(after);
  const inserted = needsTrailingSpace
    ? `${token.trigger}${value} `
    : `${token.trigger}${value}`;
  const nextText = `${before}${inserted}${after}`;

  if (nextText.length > maxLength) {
    return null;
  }

  return {
    text: nextText,
    cursorPosition: before.length + inserted.length,
  };
};

interface UseMentionAutocompleteOptions {
  text: string;
  onChange: (nextText: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
  maxLength?: number;
}

export const useMentionAutocomplete = ({
  text,
  onChange,
  textareaRef,
  disabled = false,
  maxLength = DEFAULT_MAX_TEXT_LENGTH,
}: UseMentionAutocompleteOptions) => {
  const listboxId = useId();
  const rafIdRef = useRef<number | null>(null);

  const [activeToken, setActiveToken] = useState<ActiveToken | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const tokenTrigger = activeToken?.trigger ?? null;
  const tokenQuery = activeToken?.query ?? null;
  const tokenStart = activeToken?.startIndex ?? null;

  const tokenKey =
    tokenTrigger !== null && tokenStart !== null && tokenQuery !== null
      ? `${tokenTrigger}:${tokenStart}:${tokenQuery}`
      : null;

  const isOpen = Boolean(!disabled && activeToken && tokenKey !== dismissedKey);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  // Reset autocomplete state when the form is disabled or cleared after submission.
  useEffect(() => {
    if (disabled || !text) {
      setActiveToken(null);
      setDismissedKey(null);
    }
  }, [disabled, text]);

  // Debounce and abort-guard username or hashtag suggestions for the active token.
  useEffect(() => {
    if (!isOpen || tokenTrigger === null || tokenQuery === null) {
      setSuggestions([]);
      setError("");
      setIsLoading(false);
      setActiveIndex(0);
      return;
    }

    const abortController = new AbortController();
    const isHashtag = tokenTrigger === "#";

    setSuggestions([]);
    setError("");
    setIsLoading(true);
    setActiveIndex(0);

    const timeoutId = setTimeout(async () => {
      try {
        const url = isHashtag
          ? `/api/hashtags/search?${new URLSearchParams({ q: tokenQuery }).toString()}`
          : `/api/users/search?${new URLSearchParams({
              q: tokenQuery,
              tab: "usernames",
            }).toString()}`;

        const response = await fetch(url, {
          signal: abortController.signal,
          cache: "no-store",
        });

        let data: unknown = null;
        try {
          data = await response.json();
        } catch {
          // Non-JSON response body
        }

        if (!response.ok) {
          const fallbackMessage = isHashtag
            ? "Unable to load hashtag suggestions."
            : "Unable to load user suggestions.";
          const message =
            isRecord(data) && typeof data.error === "string"
              ? data.error
              : fallbackMessage;

          throw new Error(message);
        }

        if (isHashtag) {
          if (!isHashtagSuggestionsResponse(data)) {
            throw new Error("Received an invalid hashtag response.");
          }

          setSuggestions(
            data.hashtags
              .slice(0, MAX_AUTOCOMPLETE_SUGGESTIONS)
              .map(({ tag, count }) => ({ type: "hashtag", tag, count })),
          );
        } else {
          if (!isSearchResponse(data)) {
            throw new Error("Received an invalid search response.");
          }

          setSuggestions(
            data.results
              .filter(
                (result): result is { type: "usernames" } & SearchUser =>
                  result.type === "usernames",
              )
              .slice(0, MAX_AUTOCOMPLETE_SUGGESTIONS)
              .map(({ name, username, image }) => ({
                type: "mention",
                name,
                username,
                image,
              })),
          );
        }

        setActiveIndex(0);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setSuggestions([]);
        setError(
          err instanceof Error
            ? err.message
            : isHashtag
              ? "Unable to load hashtag suggestions."
              : "Unable to load user suggestions.",
        );
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, AUTOCOMPLETE_DEBOUNCE_MS);

    return () => {
      clearTimeout(timeoutId);
      abortController.abort();
    };
  }, [isOpen, tokenTrigger, tokenQuery, tokenStart]);

  const syncTokenFromCursor = useCallback(
    (value: string, cursorPosition: number | null) => {
      if (disabled || cursorPosition === null) {
        setActiveToken(null);
        return;
      }

      const nextToken = getActiveToken(value, cursorPosition);
      setActiveToken(nextToken);

      if (!nextToken) {
        setDismissedKey(null);
      }
    },
    [disabled],
  );

  const handleTextChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      const nextValue = event.target.value;
      onChange(nextValue);
      syncTokenFromCursor(nextValue, event.target.selectionStart);
    },
    [onChange, syncTokenFromCursor],
  );

  const handleSelect = useCallback(
    (event: SyntheticEvent<HTMLTextAreaElement>) => {
      syncTokenFromCursor(
        event.currentTarget.value,
        event.currentTarget.selectionStart,
      );
    },
    [syncTokenFromCursor],
  );

  const handleBlur = useCallback(() => {
    setActiveToken(null);
  }, []);

  const selectSuggestion = useCallback(
    (value: string) => {
      if (!activeToken) {
        return;
      }

      const inserted = insertToken(text, activeToken, value, maxLength);

      if (!inserted) {
        setError(
          `Adding ${activeToken.trigger}${value} exceeds the ${maxLength}-character limit.`,
        );
        return;
      }

      onChange(inserted.text);
      setActiveToken(null);
      setDismissedKey(null);
      setSuggestions([]);
      setError("");
      setActiveIndex(0);

      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }

      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        const textarea = textareaRef.current;

        if (!textarea) {
          return;
        }

        textarea.focus();
        textarea.setSelectionRange(
          inserted.cursorPosition,
          inserted.cursorPosition,
        );
      });
    },
    [activeToken, maxLength, onChange, text, textareaRef],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (!isOpen) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setDismissedKey(tokenKey);
        return;
      }

      // Guard against keyboard selection while new suggestions are still loading.
      if (isLoading || suggestions.length === 0) {
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex(
          (prev) => (prev - 1 + suggestions.length) % suggestions.length,
        );
        return;
      }

      if (event.key === "Enter" || event.key === "Tab") {
        const selected = suggestions[activeIndex];

        if (selected) {
          event.preventDefault();
          selectSuggestion(
            selected.type === "mention" ? selected.username : selected.tag,
          );
        }
      }
    },
    [isOpen, tokenKey, isLoading, suggestions, activeIndex, selectSuggestion],
  );

  const activeDescendantId =
    isOpen && !isLoading && suggestions[activeIndex]
      ? `${listboxId}-option-${activeIndex}`
      : undefined;

  return {
    listboxId,
    activeDescendantId,
    isOpen,
    query: activeToken ? `${activeToken.trigger}${activeToken.query}` : "",
    suggestions,
    activeIndex,
    isLoading,
    error,
    setActiveIndex,
    selectSuggestion,
    handleTextChange,
    handleSelect,
    handleBlur,
    handleKeyDown,
  };
};
