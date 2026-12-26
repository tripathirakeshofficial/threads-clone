"use client";

import Image from "next/image";
import Link from "next/link";

import { formatRelativeTime } from "@/lib/utils";

export interface QuotedThreadCardMedia {
  url: string;
  key: string;
}

export type QuotedThreadCardData =
  | {
      id: string;
      publicId: string;
      text: string;
      media?: QuotedThreadCardMedia[];
      createdAt: Date | string;
      isUnavailable: false;
      author: {
        name: string;
        username: string;
        image: string;
      };
    }
  | {
      id: string;
      isUnavailable: true;
      unavailableReason: string;
    };

interface QuotedThreadCardProps {
  quotedThread: QuotedThreadCardData;
  interactive?: boolean;
}

export default function QuotedThreadCard({
  quotedThread,
  interactive = true,
}: QuotedThreadCardProps) {
  if (quotedThread.isUnavailable) {
    return (
      <div className="mt-2.5 rounded-xl border border-dark-4 bg-dark-3/40 px-3.5 py-3 text-small-regular text-gray-500">
        {quotedThread.unavailableReason}
      </div>
    );
  }

  const avatar = quotedThread.author.image || "/assets/profile.svg";
  const threadUrl = `/@${quotedThread.author.username}/thread/${quotedThread.publicId}`;
  const media = quotedThread.media ?? [];
  const hasText = Boolean(
    quotedThread.text && quotedThread.text.trim().length > 0,
  );

  const parsedDate = new Date(quotedThread.createdAt);
  const isoDate = Number.isNaN(parsedDate.getTime())
    ? undefined
    : parsedDate.toISOString();

  const content = (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Image
          src={avatar}
          alt={`${quotedThread.author.name}'s profile picture`}
          width={20}
          height={20}
          className="size-5 rounded-full object-cover"
        />
        <span className="truncate text-small-semibold text-light-1">
          {quotedThread.author.name}
        </span>
        <span className="truncate text-small-regular text-gray-500">
          @{quotedThread.author.username}
        </span>
        <span className="text-small-regular text-gray-500">·</span>
        <time
          dateTime={isoDate}
          className="shrink-0 text-small-regular text-gray-500"
          suppressHydrationWarning
        >
          {formatRelativeTime(quotedThread.createdAt)}
        </time>
      </div>

      {hasText && (
        <p className="line-clamp-4 whitespace-pre-wrap text-small-regular text-light-2">
          {quotedThread.text}
        </p>
      )}

      {media.length > 0 && (
        <div
          className={`grid gap-1.5 ${
            media.length === 1 ? "grid-cols-1" : "grid-cols-2"
          }`}
        >
          {media.slice(0, 2).map((item, index) => (
            <div
              key={item.key || item.url}
              className="relative overflow-hidden rounded-lg border border-gray-800 bg-dark-3"
            >
              <Image
                src={item.url}
                alt={`Quoted attachment ${index + 1} by ${quotedThread.author.name}`}
                width={600}
                height={400}
                className={`w-full object-cover ${
                  media.length === 1 ? "max-h-56" : "h-32"
                }`}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (!interactive) {
    return (
      <div className="mt-2.5 rounded-xl border border-dark-4 bg-dark-3/40 p-3">
        {content}
      </div>
    );
  }

  return (
    <Link
      href={threadUrl}
      className="mt-2.5 block rounded-xl border border-dark-4 bg-dark-3/40 p-3 transition-colors hover:border-gray-600 hover:bg-dark-3/70"
    >
      {content}
    </Link>
  );
}
