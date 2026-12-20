"use client";

import { Loader2 } from "lucide-react";
import Image from "next/image";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import type {
  SearchCategory,
  SearchPersonResult,
  SearchThreadResult,
  SearchUsernameResult,
} from "@/types/search";

interface SearchAutocompleteDropdownProps {
  normalizedSearchTerm: string;
  canSearch: boolean;
  isLoading: boolean;
  error: string;
  hasResults: boolean;
  people: SearchPersonResult[];
  usernames: SearchUsernameResult[];
  threads: SearchThreadResult[];
  onRetry: () => void;
  onNavigateToSearch: (tab?: SearchCategory) => void;
  onNavigateToProfile: (username: string) => void;
  onNavigateToThread: (username: string | undefined, publicId: string) => void;
}

const CategoryHeader = ({
  title,
  onSeeAll,
}: {
  title: string;
  onSeeAll: () => void;
}) => (
  <div className="flex items-center justify-between px-3 py-2">
    <span className="text-small-semibold text-light-1">{title}</span>
    <button
      type="button"
      onClick={onSeeAll}
      className="text-xs font-medium text-primary-500 transition hover:text-primary-400"
    >
      See all
    </button>
  </div>
);

const SearchAutocompleteDropdown = ({
  normalizedSearchTerm,
  canSearch,
  isLoading,
  error,
  hasResults,
  people,
  usernames,
  threads,
  onRetry,
  onNavigateToSearch,
  onNavigateToProfile,
  onNavigateToThread,
}: SearchAutocompleteDropdownProps) => {
  return (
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
              onClick={onRetry}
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
                <CategoryHeader
                  title="People"
                  onSeeAll={() => onNavigateToSearch("people")}
                />

                <CommandGroup className="px-2 pb-2">
                  {people.map((person) => (
                    <CommandItem
                      key={person.username}
                      value={`person-${person.username}`}
                      onSelect={() => onNavigateToProfile(person.username)}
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
                <CategoryHeader
                  title="Username"
                  onSeeAll={() => onNavigateToSearch("usernames")}
                />

                <CommandGroup className="px-2 pb-2">
                  {usernames.map((user) => (
                    <CommandItem
                      key={user.username}
                      value={`username-${user.username}`}
                      onSelect={() => onNavigateToProfile(user.username)}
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
                <CategoryHeader
                  title="Threads"
                  onSeeAll={() => onNavigateToSearch("threads")}
                />

                <CommandGroup className="px-2 pb-2">
                  {threads.map((thread) => {
                    const authorName = thread.author?.name ?? "Deleted user";
                    const authorUsername = thread.author?.username;
                    const authorImage =
                      thread.author?.image || "/assets/profile.svg";

                    return (
                      <CommandItem
                        key={thread.publicId}
                        value={`thread-${thread.publicId}`}
                        onSelect={() =>
                          onNavigateToThread(authorUsername, thread.publicId)
                        }
                        className="cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-light-1 data-[selected=true]:bg-dark-3 data-[selected=true]:text-light-1"
                      >
                        <Image
                          src={authorImage}
                          alt={`${authorName}'s profile picture`}
                          width={32}
                          height={32}
                          className="mt-0.5 size-8 shrink-0 rounded-full object-cover"
                        />

                        <div className="flex min-w-0 flex-col gap-1">
                          <span className="text-xs text-gray-400">
                            {authorUsername
                              ? `@${authorUsername}`
                              : "Deleted user"}
                          </span>
                          <span className="line-clamp-2 text-small-regular">
                            {thread.text}
                          </span>
                        </div>
                      </CommandItem>
                    );
                  })}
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
            onClick={() => onNavigateToSearch()}
            className="w-full rounded-lg px-3 py-2 text-center text-small-semibold text-primary-500 transition hover:bg-dark-3"
          >
            See all results for &quot;{normalizedSearchTerm}&quot;
          </button>
        </div>
      )}
    </Command>
  );
};

export default SearchAutocompleteDropdown;
