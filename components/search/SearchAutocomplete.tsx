"use client";

import { Loader2, Search } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface SearchUser {
  name: string;
  username: string;
  image: string;
}

interface SearchThread {
  publicId: string;
  text: string;
  createdAt: string;
  author: SearchUser;
}

interface SearchPersonResult extends SearchUser {
  type: "people";
}

interface SearchUsernameResult extends SearchUser {
  type: "usernames";
}

interface SearchThreadResult extends SearchThread {
  type: "threads";
}

type SearchResult =
  | SearchPersonResult
  | SearchUsernameResult
  | SearchThreadResult;

interface SearchResponse {
  results: SearchResult[];
}

type SearchCategory = "people" | "usernames" | "threads";

const MIN_SEARCH_LENGTH = 3;
const SEARCH_LIMIT = 5;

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

  const data: unknown = await response.json();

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

const SearchAutocomplete = () => {
  const router = useRouter();

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const normalizedSearchTerm = searchTerm.trim();
  const canSearch = normalizedSearchTerm.length >= MIN_SEARCH_LENGTH;

  useEffect(() => {
    if (!canSearch) {
      setSearchResults(null);
      setError("");
      setIsLoading(false);
      return;
    }

    const abortController = new AbortController();

    const timeoutId = setTimeout(async () => {
      setIsLoading(true);
      setError("");

      try {
        const categories: SearchCategory[] = ["people", "usernames", "threads"];

        const results = await Promise.all(
          categories.map((category) =>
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

        setSearchResults({
          results: results.flat(),
        });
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
  }, [normalizedSearchTerm, canSearch, retryCount]);

  const navigateToSearch = () => {
    const query = normalizedSearchTerm;

    setSearchTerm("");
    setSearchResults(null);
    setError("");
    setIsLoading(false);
    setIsOpen(false);

    router.push(`/search?q=${encodeURIComponent(query)}`);
  };

  const navigateToProfile = (username: string) => {
    setIsOpen(false);
    router.push(`/@${username}`);
  };

  const navigateToThread = (username: string, publicId: string) => {
    setIsOpen(false);
    router.push(`/@${username}/thread/${publicId}`);
  };

  const people =
    searchResults?.results.filter(
      (result): result is SearchPersonResult => result.type === "people",
    ) ?? [];

  const usernames =
    searchResults?.results.filter(
      (result): result is SearchUsernameResult => result.type === "usernames",
    ) ?? [];

  const threads =
    searchResults?.results.filter(
      (result): result is SearchThreadResult => result.type === "threads",
    ) ?? [];

  const hasResults =
    people.length > 0 || usernames.length > 0 || threads.length > 0;

  const renderCategoryHeader = (title: string) => (
    <div className="flex items-center justify-between px-3 py-2">
      <span className="text-small-semibold text-light-1">{title}</span>

      <button
        type="button"
        onClick={navigateToSearch}
        className="text-xs font-medium text-primary-500 transition hover:text-primary-400"
      >
        See all
      </button>
    </div>
  );

  return (
    <Popover
      open={isOpen && canSearch}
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
              className="!h-3.5 !w-3.5 shrink-0 text-gray-400"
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
            aria-expanded={isOpen}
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
        <Command shouldFilter={false} className="bg-transparent text-light-1">
          <CommandList className="max-h-[420px]">
            {isLoading ? (
              <div
                className="flex items-center justify-center gap-3 px-4 py-8 text-small-regular text-gray-400"
                aria-live="polite"
              >
                <Loader2 className="size-4 animate-spin" />
                Searching...
              </div>
            ) : error ? (
              <div
                className="flex flex-col items-center gap-3 px-4 py-8 text-center"
                role="alert"
              >
                <p className="text-small-regular text-red-400">{error}</p>

                <button
                  type="button"
                  onClick={() => setRetryCount((count) => count + 1)}
                  className="rounded-full bg-dark-3 px-4 py-2 text-xs font-medium text-light-1 transition hover:bg-dark-4"
                >
                  Try again
                </button>
              </div>
            ) : !hasResults ? (
              <CommandEmpty className="px-3 py-3 text-left text-small-regular text-gray-400">
                No results found for &quot;{normalizedSearchTerm}&quot;.
              </CommandEmpty>
            ) : (
              <>
                {people.length > 0 && (
                  <>
                    {renderCategoryHeader("People")}

                    <CommandGroup className="px-2 pb-2">
                      {people.map((person) => (
                        <CommandItem
                          key={person.username}
                          value={`person-${person.username}`}
                          onSelect={() => navigateToProfile(person.username)}
                          className="cursor-pointer gap-3 rounded-lg px-3 py-2.5 text-light-1 data-[selected=true]:bg-dark-3 data-[selected=true]:text-light-1"
                        >
                          <Image
                            src={person.image || "/assets/profile.svg"}
                            alt={`${person.name}'s profile picture`}
                            width={36}
                            height={36}
                            className="size-9 rounded-full object-cover"
                          />

                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="truncate text-small-semibold">
                              {person.name}
                            </span>
                            <span className="truncate text-xs text-gray-400">
                              @{person.username}
                            </span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </>
                )}

                {usernames.length > 0 && (
                  <>
                    {renderCategoryHeader("Username")}

                    <CommandGroup className="px-2 pb-2">
                      {usernames.map((user) => (
                        <CommandItem
                          key={user.username}
                          value={`username-${user.username}`}
                          onSelect={() => navigateToProfile(user.username)}
                          className="cursor-pointer rounded-lg px-3 py-2.5 text-small-regular text-light-1 data-[selected=true]:bg-dark-3 data-[selected=true]:text-light-1"
                        >
                          <span className="truncate">@{user.username}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </>
                )}

                {threads.length > 0 && (
                  <>
                    {renderCategoryHeader("Threads")}

                    <CommandGroup className="px-2 pb-2">
                      {threads.map((thread) => (
                        <CommandItem
                          key={thread.publicId}
                          value={`thread-${thread.publicId}`}
                          onSelect={() =>
                            navigateToThread(
                              thread.author.username,
                              thread.publicId,
                            )
                          }
                          className="cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-light-1 data-[selected=true]:bg-dark-3 data-[selected=true]:text-light-1"
                        >
                          <Image
                            src={thread.author.image || "/assets/profile.svg"}
                            alt={`${thread.author.name}'s profile picture`}
                            width={32}
                            height={32}
                            className="mt-0.5 size-8 shrink-0 rounded-full object-cover"
                          />

                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="text-xs text-gray-400">
                              @{thread.author.username}
                            </span>
                            <span className="line-clamp-2 text-small-regular">
                              {thread.text}
                            </span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </>
                )}
              </>
            )}
          </CommandList>

          {canSearch && !isLoading && !error && (
            <div className="border-t border-dark-4 p-2">
              <button
                type="button"
                onClick={navigateToSearch}
                className="w-full rounded-lg px-3 py-2 text-center text-small-semibold text-primary-500 transition hover:bg-dark-3"
              >
                See all results for &quot;{normalizedSearchTerm}&quot;
              </button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default SearchAutocomplete;
