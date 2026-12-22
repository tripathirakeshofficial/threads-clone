import { useCallback, useEffect, useState } from "react";

import { parseHashtagSearchTerm } from "@/lib/search/search-helpers";
import {
  isRecord,
  isSearchResponse,
  type SearchResponse,
  type SearchTab,
} from "@/lib/validations/search";

export const MIN_SEARCH_LENGTH = 3;
export const MAX_SEARCH_LENGTH = 50;
const SEARCH_DEBOUNCE_MS = 300;

const isSearchableQuery = (query: string): boolean =>
  query.length >= MIN_SEARCH_LENGTH || parseHashtagSearchTerm(query) !== null;

const parseTab = (value: string | null): SearchTab => {
  const validTabs: SearchTab[] = ["top", "people", "usernames", "threads"];

  return validTabs.includes(value as SearchTab) ? (value as SearchTab) : "top";
};

const parsePage = (value: string | null): number => {
  const page = Number(value);

  return Number.isSafeInteger(page) && page > 0 && page <= 1000 ? page : 1;
};

interface UseSearchResultsParams {
  initialQuery?: string;
  initialTab?: SearchTab;
  initialPage?: number;
}

/**
 * Manages full-page search state, debounced query input, URL history sync,
 * and abort-safe fetching.
 */
export const useSearchResults = ({
  initialQuery = "",
  initialTab = "top",
  initialPage = 1,
}: UseSearchResultsParams) => {
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [activeTab, setActiveTab] = useState<SearchTab>(initialTab);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [searchVersion, setSearchVersion] = useState(0);

  const [searchResults, setSearchResults] = useState<SearchResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(
    isSearchableQuery(initialQuery.trim()),
  );
  const [error, setError] = useState("");

  const normalizedSearchTerm = searchTerm.trim();
  const canSearch = isSearchableQuery(normalizedSearchTerm);

  // Debounce only typing so tab switches, pagination, and submits fire immediately
  useEffect(() => {
    if (normalizedSearchTerm === debouncedQuery) {
      return;
    }

    if (!isSearchableQuery(normalizedSearchTerm)) {
      setDebouncedQuery(normalizedSearchTerm);
      return;
    }

    const timeoutId = setTimeout(() => {
      setDebouncedQuery(normalizedSearchTerm);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeoutId);
  }, [normalizedSearchTerm, debouncedQuery]);

  // Keep the URL synchronized with the active search state
  useEffect(() => {
    const effectivePage = searchResults?.page ?? currentPage;
    const params = new URLSearchParams();

    if (debouncedQuery) {
      params.set("q", debouncedQuery);
    }

    if (activeTab !== "top") {
      params.set("tab", activeTab);
    }

    if (effectivePage > 1) {
      params.set("page", String(effectivePage));
    }

    const queryString = params.toString();
    const nextUrl = queryString ? `/search?${queryString}` : "/search";
    const currentUrl = `${window.location.pathname}${window.location.search}`;

    if (currentUrl !== nextUrl) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [debouncedQuery, activeTab, currentPage, searchResults?.page]);

  // Restore search state when navigating with browser Back or Forward
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const nextQuery = params.get("q") ?? "";

      setSearchTerm(nextQuery);
      setDebouncedQuery(nextQuery.trim());
      setActiveTab(parseTab(params.get("tab")));
      setCurrentPage(parsePage(params.get("page")));
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Synchronize state when the server provides new search parameters
  useEffect(() => {
    setSearchTerm(initialQuery);
    setDebouncedQuery(initialQuery.trim());
    setActiveTab(initialTab);
    setCurrentPage(initialPage);
  }, [initialQuery, initialTab, initialPage]);

  // Fetch results whenever the debounced query, tab, page, or manual submit changes
  useEffect(() => {
    setSearchResults(null);
    setError("");

    if (!isSearchableQuery(debouncedQuery)) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const abortController = new AbortController();

    const fetchResults = async () => {
      try {
        const params = new URLSearchParams({
          q: debouncedQuery,
          tab: activeTab,
          page: String(currentPage),
        });

        const response = await fetch(`/api/users/search?${params.toString()}`, {
          signal: abortController.signal,
          cache: "no-store",
        });

        let data: unknown = null;
        try {
          data = await response.json();
        } catch {
          // Non-JSON response (e.g., proxy or server HTML error page)
        }

        if (!response.ok) {
          const errorMessage =
            isRecord(data) && typeof data.error === "string"
              ? data.error
              : "Unable to search. Please try again.";

          throw new Error(errorMessage);
        }

        if (!isSearchResponse(data)) {
          throw new Error("Received an invalid search response.");
        }

        setSearchResults(data);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setSearchResults(null);
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.",
        );
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void fetchResults();

    return () => {
      abortController.abort();
    };
  }, [debouncedQuery, activeTab, currentPage, searchVersion]);

  const handleSearchChange = useCallback((value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  }, []);

  const handleSearchSubmit = useCallback(() => {
    setDebouncedQuery(searchTerm.trim());
    setCurrentPage(1);
    setSearchVersion((version) => version + 1);
  }, [searchTerm]);

  const handleTabChange = useCallback((tab: SearchTab) => {
    setActiveTab(tab);
    setCurrentPage(1);
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
  }, []);

  return {
    searchTerm,
    activeTab,
    canSearch,
    searchResults,
    isLoading,
    error,
    handleSearchChange,
    handleSearchSubmit,
    handleTabChange,
    handlePageChange,
  };
};
