"use client";

import { Hash, Loader2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef } from "react";

import type { AutocompleteSuggestion } from "@/hooks/useMentionAutocomplete";

interface MentionAutocompleteDropdownProps {
  id: string;
  query: string;
  suggestions: AutocompleteSuggestion[];
  activeIndex: number;
  isLoading: boolean;
  error: string;
  onSelect: (value: string) => void;
  onActiveIndexChange: (index: number) => void;
}

const MentionAutocompleteDropdown = ({
  id,
  query,
  suggestions,
  activeIndex,
  isLoading,
  error,
  onSelect,
  onActiveIndexChange,
}: MentionAutocompleteDropdownProps) => {
  const activeItemRef = useRef<HTMLLIElement>(null);

  const isHashtag = query.startsWith("#");
  const displayQuery = isHashtag || query.startsWith("@") ? query : `@${query}`;

  useEffect(() => {
    if (isLoading || error || suggestions.length === 0) {
      return;
    }

    activeItemRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, error, isLoading, suggestions]);

  // Keep brand-new hashtags unobtrusive when no existing match is found.
  if (isHashtag && !isLoading && !error && suggestions.length === 0) {
    return null;
  }

  return (
    <div className="absolute right-0 left-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-dark-4 bg-dark-2 shadow-lg">
      {isLoading ? (
        <div
          className="flex items-center gap-2 px-3 py-3 text-small-regular text-gray-400"
          aria-live="polite"
        >
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          <span>
            {isHashtag ? "Searching hashtags..." : "Searching users..."}
          </span>
        </div>
      ) : error ? (
        <p role="alert" className="px-3 py-3 text-small-regular text-red-400">
          {error}
        </p>
      ) : suggestions.length === 0 ? (
        <p className="px-3 py-3 text-small-regular text-gray-400">
          No users found for &quot;{displayQuery}&quot;.
        </p>
      ) : (
        <ul
          id={id}
          role="listbox"
          aria-label={isHashtag ? "Hashtag suggestions" : "Mention suggestions"}
          className="max-h-60 scroll-py-1 overflow-y-auto py-1"
        >
          {suggestions.map((item, index) => {
            const isActive = index === activeIndex;
            const key =
              item.type === "mention"
                ? `mention-${item.username}`
                : `hashtag-${item.tag}`;
            const selectValue =
              item.type === "mention" ? item.username : item.tag;

            return (
              <li
                key={key}
                ref={isActive ? activeItemRef : null}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={isActive}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => onActiveIndexChange(index)}
                  onClick={() => onSelect(selectValue)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${
                    isActive
                      ? "bg-dark-3 text-light-1"
                      : "text-light-1 hover:bg-dark-3"
                  }`}
                >
                  {item.type === "mention" ? (
                    <>
                      <Image
                        src={item.image || "/assets/profile.svg"}
                        alt={`${item.name}'s profile picture`}
                        width={32}
                        height={32}
                        className="size-8 shrink-0 rounded-full object-cover"
                      />

                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-small-semibold">
                          {item.name}
                        </span>
                        <span className="truncate text-xs text-gray-400">
                          @{item.username}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-dark-4 text-primary-500">
                        <Hash className="size-4" aria-hidden="true" />
                      </span>

                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-small-semibold">
                          #{item.tag}
                        </span>
                        <span className="truncate text-xs text-gray-400">
                          {item.count} {item.count === 1 ? "thread" : "threads"}
                        </span>
                      </div>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default MentionAutocompleteDropdown;
