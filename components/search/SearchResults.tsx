"use client";

import { useCallback, useEffect, useState } from "react";

import SearchInput from "@/components/search/SearchInput";
import SearchPagination from "@/components/search/SearchPagination";
import SearchResultItem from "@/components/search/SearchResultItem";
import SearchTabs from "@/components/search/SearchTabs";
import {
  isRecord,
  isSearchResponse,
  type SearchResponse,
  type SearchTab,
} from "@/lib/validations/search";

interface SearchResultsProps {
  initialQuery?: string;
  initialTab?: SearchTab;
  initialPage?: number;
}

const MIN_SEARCH_LENGTH = 3;
const MAX_SEARCH_LENGTH = 50;

const parseTab = (value: string | null): SearchTab => {
  const validTabs: SearchTab[] = ["top", "people", "usernames", "threads"];

  return validTabs.includes(value as SearchTab) ? (value as SearchTab) : "top";
};

const parsePage = (value: string | null): number => {
  const page = Number(value);

  return Number.isSafeInteger(page) && page > 0 && page <= 1000 ? page : 1;
};

const SearchResults = ({
  initialQuery = "",
  initialTab = "top",
  initialPage = 1,
}: SearchResultsProps) => {
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<SearchTab>(initialTab);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [searchVersion, setSearchVersion] = useState(0);

  const [searchResults, setSearchResults] = useState<SearchResponse | null>(
    null,
  );

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const normalizedSearchTerm = searchTerm.trim();
  const canSearch = normalizedSearchTerm.length >= MIN_SEARCH_LENGTH;

  // Keep the URL synchronized with the current search state.
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      const params = new URLSearchParams();

      if (normalizedSearchTerm) {
        params.set("q", normalizedSearchTerm);
      }

      if (activeTab !== "top") {
        params.set("tab", activeTab);
      }

      if (currentPage > 1) {
        params.set("page", String(currentPage));
      }

      const queryString = params.toString();
      const nextUrl = queryString ? `/search?${queryString}` : "/search";
      const currentUrl = `${window.location.pathname}${window.location.search}`;

      if (currentUrl !== nextUrl) {
        window.history.replaceState(window.history.state, "", nextUrl);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [normalizedSearchTerm, activeTab, currentPage]);

  // Restore search state when navigating with browser Back or Forward.
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);

      setSearchTerm(params.get("q") ?? "");
      setActiveTab(parseTab(params.get("tab")));
      setCurrentPage(parsePage(params.get("page")));
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Synchronize state when the server provides new search parameters.
  useEffect(() => {
    setSearchTerm(initialQuery);
    setActiveTab(initialTab);
    setCurrentPage(initialPage);
  }, [initialQuery, initialTab, initialPage]);

  // Fetch results whenever the query, tab, page, or submission changes.
  useEffect(() => {
    // Clear results from the previous search immediately.
    setSearchResults(null);
    setError("");

    if (!canSearch) {
      setIsLoading(false);
      return;
    }

    // Show the loading state while the request is being debounced.
    setIsLoading(true);

    const abortController = new AbortController();

    const timeoutId = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: normalizedSearchTerm,
          tab: activeTab,
          page: String(currentPage),
        });

        const response = await fetch(`/api/users/search?${params.toString()}`, {
          signal: abortController.signal,
          cache: "no-store",
        });

        const data: unknown = await response.json();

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

        // Synchronize pagination when the API corrects an out-of-range page.
        if (data.page !== currentPage) {
          setCurrentPage(data.page);
        }

        setSearchResults(data);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setSearchResults(null);
        setError(
          error instanceof Error
            ? error.message
            : "Something went wrong. Please try again.",
        );
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timeoutId);
      abortController.abort();
    };
  }, [normalizedSearchTerm, activeTab, currentPage, canSearch, searchVersion]);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  const handleSearchSubmit = useCallback(() => {
    setCurrentPage(1);
    setSearchVersion((version) => version + 1);
  }, []);

  const handleTabChange = useCallback((tab: SearchTab) => {
    setActiveTab(tab);
    setCurrentPage(1);
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
  }, []);

  return (
    <section className="flex flex-col gap-6">
      <SearchInput
        value={searchTerm}
        minLength={MIN_SEARCH_LENGTH}
        maxLength={MAX_SEARCH_LENGTH}
        onChange={handleSearchChange}
        onSubmit={handleSearchSubmit}
      />

      <SearchTabs
        activeTab={activeTab}
        canSearch={canSearch}
        counts={searchResults?.counts ?? null}
        onTabChange={handleTabChange}
      />

      {!canSearch ? (
        <p className="py-8 text-center text-sm text-gray-500">
          Search for people, usernames and threads.
        </p>
      ) : (
        <div aria-live="polite" aria-busy={isLoading}>
          {isLoading ? (
            <p className="py-8 text-center text-sm text-gray-500">
              Searching...
            </p>
          ) : error ? (
            <p role="alert" className="py-8 text-center text-sm text-red-500">
              {error}
            </p>
          ) : searchResults ? (
            <div className="flex flex-col gap-5">
              {searchResults.results.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {searchResults.results.map((result) => (
                    <SearchResultItem
                      key={
                        result.type === "threads"
                          ? result.publicId
                          : `${result.type}-${result.username}`
                      }
                      result={result}
                      activeTab={activeTab}
                    />
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-gray-500">
                  No results found.
                </p>
              )}

              <SearchPagination
                currentPage={currentPage}
                totalPages={searchResults.totalPages}
                isLoading={isLoading}
                onPageChange={handlePageChange}
              />
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
};

export default SearchResults;
