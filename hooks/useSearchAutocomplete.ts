import { useEffect, useMemo, useState } from "react";

import { parseHashtagSearchTerm } from "@/lib/search/search-helpers";
import type {
  SearchCategory,
  SearchPersonResult,
  SearchResponse,
  SearchResult,
  SearchThreadResult,
  SearchUsernameResult,
} from "@/types/search";

export const MIN_SEARCH_LENGTH = 3;
const SEARCH_LIMIT = 5;
const DEBOUNCE_MS = 300;
const CATEGORIES: SearchCategory[] = ["people", "usernames", "threads"];

const parseJsonSafely = async (response: Response): Promise<unknown> => {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return null;
  }

  try {
    return await response.json();
  } catch {
    return null;
  }
};

/**
 * Fetches a single search category with cancellation support and runtime
 * response validation so malformed or non-JSON server errors surface cleanly.
 */
const fetchCategoryResults = async (
  searchTerm: string,
  category: SearchCategory,
  signal: AbortSignal,
): Promise<SearchResult[]> => {
  const params = new URLSearchParams({
    q: searchTerm,
    tab: category,
  });

  const response = await fetch(`/api/users/search?${params.toString()}`, {
    signal,
    cache: "no-store",
  });

  const data = await parseJsonSafely(response);

  if (!response.ok) {
    const errorMessage =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : "Unable to search. Please try again.";

    throw new Error(errorMessage);
  }

  if (
    typeof data !== "object" ||
    data === null ||
    !("results" in data) ||
    !Array.isArray(data.results)
  ) {
    throw new Error("Received an invalid search response.");
  }

  return (data as SearchResponse).results.slice(0, SEARCH_LIMIT);
};

/**
 * Manages debounced, abortable autocomplete queries across all search categories.
 * Uses `Promise.allSettled` so partial category failures still render available
 * results, and flips `isLoading` before the debounce fires to avoid an empty flash.
 */
export const useSearchAutocomplete = (searchTerm: string) => {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const normalizedSearchTerm = searchTerm.trim();
  const canSearch =
    normalizedSearchTerm.length >= MIN_SEARCH_LENGTH ||
    parseHashtagSearchTerm(normalizedSearchTerm) !== null;

  useEffect(() => {
    if (!canSearch) {
      setResults([]);
      setError("");
      setIsLoading(false);
      return;
    }

    const abortController = new AbortController();

    // Flip loading immediately so the dropdown never flashes "No results" during the debounce window
    setIsLoading(true);
    setError("");

    const timeoutId = setTimeout(async () => {
      try {
        const settled = await Promise.allSettled(
          CATEGORIES.map((category) =>
            fetchCategoryResults(
              normalizedSearchTerm,
              category,
              abortController.signal,
            ),
          ),
        );

        if (abortController.signal.aborted) {
          return;
        }

        const fulfilledResults = settled.flatMap((outcome) =>
          outcome.status === "fulfilled" ? outcome.value : [],
        );

        const allFailed = settled.every(
          (outcome) => outcome.status === "rejected",
        );

        // Only surface an error state if every category failed; otherwise show partial results
        if (allFailed) {
          const firstRejection = settled.find(
            (outcome): outcome is PromiseRejectedResult =>
              outcome.status === "rejected",
          );
          const reason = firstRejection?.reason;

          if (reason instanceof Error && reason.name === "AbortError") {
            return;
          }

          setResults([]);
          setError(
            reason instanceof Error
              ? reason.message
              : "Something went wrong. Please try again.",
          );
          return;
        }

        setResults(fulfilledResults);
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timeoutId);
      abortController.abort();
    };
  }, [normalizedSearchTerm, canSearch, retryCount]);

  const people = useMemo(
    () =>
      results.filter(
        (result): result is SearchPersonResult => result.type === "people",
      ),
    [results],
  );

  const usernames = useMemo(
    () =>
      results.filter(
        (result): result is SearchUsernameResult => result.type === "usernames",
      ),
    [results],
  );

  const threads = useMemo(
    () =>
      results.filter(
        (result): result is SearchThreadResult => result.type === "threads",
      ),
    [results],
  );

  const hasResults =
    people.length > 0 || usernames.length > 0 || threads.length > 0;

  const retry = () => setRetryCount((count) => count + 1);
  const reset = () => {
    setResults([]);
    setError("");
    setIsLoading(false);
  };

  return {
    normalizedSearchTerm,
    canSearch,
    people,
    usernames,
    threads,
    hasResults,
    isLoading,
    error,
    retry,
    reset,
  };
};
