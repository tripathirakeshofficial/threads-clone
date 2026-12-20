"use client";

import { Loader2, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  MIN_SEARCH_LENGTH,
  useSearchAutocomplete,
} from "@/hooks/useSearchAutocomplete";
import type { SearchCategory } from "@/types/search";

// Lazy-load the cmdk dropdown so it is only fetched when a user actively searches
const SearchAutocompleteDropdown = dynamic(
  () => import("@/components/search/SearchAutocompleteDropdown"),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex items-center justify-center gap-3 px-4 py-8 text-small-regular text-gray-400"
        aria-live="polite"
      >
        <Loader2 className="size-4 animate-spin" />
        Searching...
      </div>
    ),
  },
);

const SearchAutocomplete = () => {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const {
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
  } = useSearchAutocomplete(searchTerm);

  const isDropdownOpen = isOpen && canSearch;

  const navigateToSearch = (tab?: SearchCategory) => {
    const params = new URLSearchParams({ q: normalizedSearchTerm });
    if (tab) {
      params.set("tab", tab);
    }

    setSearchTerm("");
    setIsOpen(false);
    reset();

    router.push(`/search?${params.toString()}`);
  };

  const navigateToProfile = (username: string) => {
    setIsOpen(false);
    router.push(`/@${username}`);
  };

  const navigateToThread = (
    username: string | undefined,
    publicId: string,
  ) => {
    setIsOpen(false);
    const href = username
      ? `/@${username}/thread/${publicId}`
      : `/thread/${publicId}`;
    router.push(href);
  };

  return (
    <Popover
      open={isDropdownOpen}
      onOpenChange={(open) => setIsOpen(open && canSearch)}
    >
      <PopoverTrigger asChild>
        <div className="relative w-full max-w-[480px]">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
            <Search
              aria-hidden="true"
              width={14}
              height={14}
              strokeWidth={1.75}
              className="h-3.5! w-3.5! shrink-0 text-gray-400"
            />
          </span>

          <Input
            type="search"
            value={searchTerm}
            onChange={(event) => {
              const value = event.target.value;
              setSearchTerm(value);
              setIsOpen(value.trim().length >= MIN_SEARCH_LENGTH);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && canSearch) {
                event.preventDefault();
                navigateToSearch();
              }
            }}
            onFocus={() => {
              if (canSearch) setIsOpen(true);
            }}
            placeholder="Search users, usernames or threads..."
            autoComplete="off"
            aria-label="Search users, usernames or threads"
            aria-expanded={isDropdownOpen}
            className="h-11 rounded-full border-dark-4 bg-dark-2 pl-9 pr-4 text-small-regular text-light-1 placeholder:text-gray-500 focus-visible:ring-primary-500"
          />
        </div>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={8}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="w-[min(480px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-dark-4 bg-dark-2 p-0 text-light-1 shadow-xl"
      >
        {isDropdownOpen && (
          <SearchAutocompleteDropdown
            normalizedSearchTerm={normalizedSearchTerm}
            canSearch={canSearch}
            isLoading={isLoading}
            error={error}
            hasResults={hasResults}
            people={people}
            usernames={usernames}
            threads={threads}
            onRetry={retry}
            onNavigateToSearch={navigateToSearch}
            onNavigateToProfile={navigateToProfile}
            onNavigateToThread={navigateToThread}
          />
        )}
      </PopoverContent>
    </Popover>
  );
};

export default SearchAutocomplete;
