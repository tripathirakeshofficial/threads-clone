"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import type {
  SearchResult,
  SearchTab,
  SearchThread,
  SearchUser,
} from "@/lib/validations/search";

interface SearchResultItemProps {
  result: SearchResult;
  activeTab: SearchTab;
}

interface SearchAvatarProps {
  src: string;
  alt: string;
  size: number;
}

const FALLBACK_IMAGE = "/assets/profile.svg";

const SearchAvatar = ({ src, alt, size }: SearchAvatarProps) => {
  const [imageSrc, setImageSrc] = useState(src || FALLBACK_IMAGE);

  return (
    <Image
      src={imageSrc}
      alt={alt}
      width={size}
      height={size}
      onError={() => {
        if (imageSrc !== FALLBACK_IMAGE) {
          setImageSrc(FALLBACK_IMAGE);
        }
      }}
      className="shrink-0 rounded-full object-cover"
      style={{ width: size, height: size }}
    />
  );
};

const formatDate = (value: string): string => {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

const renderUserResult = (user: SearchUser) => (
  <Link
    href={`/@${user.username}`}
    className="flex min-w-0 items-center gap-3 rounded-xl p-3 transition-colors hover:bg-dark-3"
  >
    <SearchAvatar
      src={user.image}
      alt={`${user.name}'s profile picture`}
      size={48}
    />

    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-sm font-semibold text-light-1">
        {user.name}
      </span>

      <span className="truncate text-xs text-gray-500">@{user.username}</span>
    </div>
  </Link>
);

const renderThreadResult = (thread: SearchThread) => (
  <Link
    href={`/@${thread.author.username}/thread/${thread.publicId}`}
    className="flex flex-col gap-3 rounded-xl p-3 transition-colors hover:bg-dark-3"
  >
    <div className="flex min-w-0 items-center gap-3">
      <SearchAvatar
        src={thread.author.image}
        alt={`${thread.author.name}'s profile picture`}
        size={40}
      />

      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-sm font-semibold text-light-1">
          {thread.author.name}
        </span>

        <span className="truncate text-xs text-gray-500">
          @{thread.author.username} · {formatDate(thread.createdAt)}
        </span>
      </div>
    </div>

    <p className="whitespace-pre-wrap wrap-break-word text-sm text-light-1">
      {thread.text}
    </p>
  </Link>
);

const SearchResultItem = ({ result, activeTab }: SearchResultItemProps) => (
  <article className="flex flex-col gap-2">
    {activeTab === "top" && (
      <span className="px-3 text-xs font-medium uppercase tracking-wide text-gray-500">
        {result.type === "people"
          ? "Person"
          : result.type === "usernames"
            ? "Username"
            : "Thread"}
      </span>
    )}

    {result.type === "threads"
      ? renderThreadResult(result)
      : renderUserResult(result)}
  </article>
);

export default SearchResultItem;
