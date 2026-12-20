"use client";

import SearchInput from "@/components/search/SearchInput";
import SearchPagination from "@/components/search/SearchPagination";
import SearchResultItem from "@/components/search/SearchResultItem";
import SearchTabs from "@/components/search/SearchTabs";
import {
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  useSearchResults,
} from "@/hooks/useSearchResults";
import type { SearchTab } from "@/lib/validations/search";

interface SearchResultsProps {
  initialQuery?: string;
  initialTab?: SearchTab;
  initialPage?: number;
}

const SearchResults = ({
  initialQuery = "",
  initialTab = "top",
  initialPage = 1,
}: SearchResultsProps) => {
  const {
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
  } = useSearchResults({
    initialQuery,
    initialTab,
    initialPage,
  });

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
                currentPage={searchResults.page}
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
