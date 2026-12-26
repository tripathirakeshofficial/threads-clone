"use client";

import { Heart, MessageCircle, Quote, Repeat2 } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import QuotedThreadCard, {
  type QuotedThreadCardData,
} from "@/components/threads/QuotedThreadCard";
import ThreadText from "@/components/threads/ThreadText";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useThreadActions } from "@/hooks/useThreadActions";
import { formatRelativeTime } from "@/lib/utils";

// Lazy-load modals so Radix dialogs aren't bundled on every feed card
const DeleteThreadDialog = dynamic(
  () => import("@/components/threads/DeleteThreadDialog"),
  { ssr: false },
);

const QuoteThreadDialog = dynamic(
  () => import("@/components/threads/QuoteThreadDialog"),
  { ssr: false },
);

export interface ThreadCardMedia {
  url: string;
  key: string;
}

export interface ThreadCardCommunity {
  publicId: string;
  name: string;
}

export interface ThreadCardLatestReply {
  id: string;
  text: string;
  hasMedia: boolean;
  author: {
    name: string;
    username: string;
    image: string;
  };
}

export interface ThreadCardRepostedBy {
  name: string;
  username: string;
  repostedAt: Date | string;
}

interface ThreadCardProps {
  id: string;
  publicId: string;
  isReply: boolean;
  text: string;
  media?: ThreadCardMedia[];
  mentions?: string[];
  createdAt: Date | string;
  authorId: string;
  currentUserId: string;
  canDelete?: boolean;
  community?: ThreadCardCommunity | null;
  likeCount: number;
  isLiked: boolean;
  repostCount?: number;
  quoteCount?: number;
  isReposted?: boolean;
  canRepostOrQuote?: boolean;
  hideCounts?: boolean;
  replyCount?: number;
  latestReply?: ThreadCardLatestReply | null;
  quotedThread?: QuotedThreadCardData | null;
  repostedBy?: ThreadCardRepostedBy | null;
  onReplyClick?: () => void;
  author: {
    name: string;
    username: string;
    image: string;
  };
}

const ThreadCard = ({
  id,
  publicId,
  isReply,
  text,
  media = [],
  mentions = [],
  createdAt,
  authorId,
  currentUserId,
  canDelete = false,
  community = null,
  likeCount: initialLikeCount,
  isLiked: initialIsLiked,
  repostCount: initialRepostCount = 0,
  quoteCount = 0,
  isReposted: initialIsReposted = false,
  canRepostOrQuote = !isReply,
  hideCounts = false,
  replyCount = 0,
  latestReply = null,
  quotedThread = null,
  repostedBy = null,
  onReplyClick,
  author,
}: ThreadCardProps) => {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isRepostMenuOpen, setIsRepostMenuOpen] = useState(false);
  const [isQuoteDialogOpen, setIsQuoteDialogOpen] = useState(false);

  const avatar = author.image || "/assets/profile.svg";
  const isOwner = Boolean(currentUserId) && authorId === currentUserId;
  const showDelete = isOwner || canDelete;
  const isGuest = !currentUserId;
  const profileUrl = `/@${author.username}`;
  const threadUrl = `${profileUrl}/thread/${publicId}`;

  const parsedDate = new Date(createdAt);
  const isoDate = Number.isNaN(parsedDate.getTime())
    ? undefined
    : parsedDate.toISOString();

  const {
    errorMessage,
    setErrorMessage,
    likeCount,
    isLiked,
    repostCount,
    isReposted,
    isDeletePending,
    isLikePending,
    isRepostPending,
    handleLike,
    handleRepost,
    handleDelete,
  } = useThreadActions({
    id,
    isReply,
    isGuest,
    threadUrl,
    initialLikeCount,
    initialIsLiked,
    initialRepostCount,
    initialIsReposted,
    canRepostOrQuote,
  });

  const openDeleteDialog = () => {
    if (isDeletePending) return;
    setErrorMessage("");
    setIsDeleteDialogOpen(true);
  };

  const closeDeleteDialog = () => {
    setErrorMessage("");
    setIsDeleteDialogOpen(false);
  };

  const hasText = Boolean(text && text.trim().length > 0);
  const hasMedia = media.length > 0;
  const totalShareCount = repostCount + quoteCount;
  const canOpenRepostMenu = !isGuest && (canRepostOrQuote || isReposted);

  const mediaGrid = hasMedia ? (
    <div
      className={`mt-2 grid gap-2 ${
        media.length === 1 ? "grid-cols-1" : "grid-cols-2"
      }`}
    >
      {media.map((item, index) => (
        <div
          key={item.key || item.url}
          className="relative overflow-hidden rounded-xl border border-gray-800 bg-dark-3"
        >
          <Image
            src={item.url}
            alt={`Thread attachment ${index + 1} by ${author.name}`}
            width={800}
            height={600}
            className={`w-full object-cover ${
              media.length === 1 ? "max-h-96" : "h-48"
            }`}
          />
        </div>
      ))}
    </div>
  ) : null;

  return (
    <>
      <article id={id} className="thread-card">
        <Link href={profileUrl} aria-label={`${author.name}'s profile`}>
          <Image
            src={avatar}
            alt={`${author.name}'s profile picture`}
            width={40}
            height={40}
            className="thread-card_avatar"
          />
        </Link>

        <div className="thread-card_content">
          {repostedBy && (
            <div className="mb-1 flex items-center gap-1.5 text-subtle-medium text-gray-500">
              <Repeat2 className="size-3.5" aria-hidden="true" />
              <Link
                href={`/@${repostedBy.username}`}
                className="hover:text-light-2 hover:underline"
              >
                {repostedBy.name} reposted
              </Link>
            </div>
          )}

          <div className="thread-card_header">
            <Link
              href={profileUrl}
              className="text-small-semibold text-light-1"
            >
              {author.name}
            </Link>

            <span className="text-small-regular text-gray-500">
              @{author.username}
            </span>

            <span className="text-small-regular text-gray-500">·</span>

            <time
              dateTime={isoDate}
              className="text-small-regular text-gray-500"
              suppressHydrationWarning
            >
              {formatRelativeTime(createdAt)}
            </time>

            {community && (
              <Link
                href={`/communities/${community.publicId}`}
                className="rounded-full bg-dark-3 px-2 py-0.5 text-xs text-light-2 transition hover:bg-dark-4"
              >
                {community.name}
              </Link>
            )}

            {showDelete && (
              <Button
                type="button"
                variant="ghost"
                onClick={openDeleteDialog}
                disabled={isDeletePending}
                className="ml-auto h-auto px-2 py-1 text-small-regular text-red-500 hover:bg-transparent hover:text-red-400"
              >
                Delete
              </Button>
            )}
          </div>

          {hasText && (
            <p className="thread-card_text whitespace-pre-wrap">
              <ThreadText
                text={text}
                mentions={mentions}
                threadHref={isReply ? threadUrl : threadUrl}
              />
            </p>
          )}

          {hasMedia && (
            <Link href={threadUrl} className="block">
              {mediaGrid}
            </Link>
          )}

          {quotedThread && <QuotedThreadCard quotedThread={quotedThread} />}

          <div className="mt-3 flex items-center gap-5">
            <button
              type="button"
              onClick={handleLike}
              disabled={isGuest}
              aria-disabled={isLikePending}
              aria-label={
                isGuest
                  ? "Sign in to like this thread"
                  : isLiked
                    ? "Unlike thread"
                    : "Like thread"
              }
              aria-pressed={isLiked}
              className={`inline-flex h-5 items-center gap-1.5 text-small-regular leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                isLiked
                  ? "text-red-500 hover:text-red-400"
                  : "text-gray-500 hover:text-red-400"
              }`}
            >
              <Heart
                strokeWidth={1.75}
                className={`size-4 shrink-0 ${isLiked ? "fill-current" : ""}`}
                aria-hidden="true"
              />
              {!hideCounts && <span>{likeCount}</span>}
            </button>

            {isReply && onReplyClick ? (
              <button
                type="button"
                onClick={onReplyClick}
                disabled={isGuest}
                aria-label={`Reply to @${author.username}`}
                className="inline-flex h-5 items-center gap-1.5 text-small-regular leading-none text-gray-500 transition-colors hover:text-light-1 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <MessageCircle
                  strokeWidth={1.75}
                  className="size-4 shrink-0"
                  aria-hidden="true"
                />
                {!hideCounts && <span>{replyCount}</span>}
              </button>
            ) : (
              <Link
                href={threadUrl}
                aria-label={`Reply to thread (${replyCount} ${replyCount === 1 ? "reply" : "replies"})`}
                className="inline-flex h-5 items-center gap-1.5 text-small-regular leading-none text-gray-500 transition-colors hover:text-light-1"
              >
                <MessageCircle
                  strokeWidth={1.75}
                  className="size-4 shrink-0"
                  aria-hidden="true"
                />
                {!hideCounts && <span>{replyCount}</span>}
              </Link>
            )}

            {!isReply && (
              <Popover
                open={isRepostMenuOpen}
                onOpenChange={setIsRepostMenuOpen}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    disabled={!canOpenRepostMenu}
                    aria-disabled={isRepostPending}
                    aria-label={
                      isGuest
                        ? "Sign in to repost or quote this thread"
                        : !canRepostOrQuote && !isReposted
                          ? "Private threads cannot be reposted or quoted"
                          : isReposted
                            ? "Reposted — open repost or quote options"
                            : "Repost or quote thread"
                    }
                    className={`inline-flex h-5 items-center gap-1.5 text-small-regular leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      isReposted
                        ? "text-emerald-400 hover:text-emerald-300"
                        : "text-gray-500 hover:text-light-1"
                    }`}
                  >
                    <Repeat2
                      strokeWidth={1.75}
                      className="size-[18px] shrink-0"
                      aria-hidden="true"
                    />
                    {!hideCounts && <span>{totalShareCount}</span>}
                  </button>
                </PopoverTrigger>

                <PopoverContent
                  align="start"
                  className="w-44 border-dark-4 bg-dark-2 p-1.5 text-light-1"
                >
                  <button
                    type="button"
                    disabled={isRepostPending}
                    onClick={() => {
                      setIsRepostMenuOpen(false);
                      handleRepost();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-small-medium transition-colors hover:bg-dark-3 disabled:opacity-50"
                  >
                    <Repeat2
                      className={`size-4 ${isReposted ? "text-emerald-400" : ""}`}
                      aria-hidden="true"
                    />
                    <span>{isReposted ? "Remove repost" : "Repost"}</span>
                  </button>

                  {canRepostOrQuote && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsRepostMenuOpen(false);
                        setIsQuoteDialogOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-small-medium transition-colors hover:bg-dark-3"
                    >
                      <Quote className="size-4" aria-hidden="true" />
                      <span>Quote</span>
                    </button>
                  )}
                </PopoverContent>
              </Popover>
            )}
          </div>

          {!isReply && latestReply && (
            <div className="mt-2.5 flex flex-col gap-1 border-l-2 border-dark-4 pl-3">
              <p className="line-clamp-2 text-small-regular text-light-2">
                <Link
                  href={`/@${latestReply.author.username}`}
                  className="mr-1.5 font-semibold text-light-1 hover:underline"
                >
                  @{latestReply.author.username}
                </Link>
                {latestReply.text.trim().length > 0
                  ? latestReply.text
                  : latestReply.hasMedia
                    ? "Shared an image"
                    : ""}
              </p>

              {replyCount > 1 && (
                <Link
                  href={threadUrl}
                  className="text-xs text-gray-400 transition-colors hover:text-light-1 hover:underline"
                >
                  View all {replyCount} replies
                </Link>
              )}
            </div>
          )}

          {errorMessage && !isDeleteDialogOpen && (
            <p role="alert" className="text-small-regular text-red-500">
              {errorMessage}
            </p>
          )}
        </div>
      </article>

      {isDeleteDialogOpen && (
        <DeleteThreadDialog
          open={isDeleteDialogOpen}
          isReply={isReply}
          isPending={isDeletePending}
          errorMessage={errorMessage}
          onOpenChange={setIsDeleteDialogOpen}
          onCancel={closeDeleteDialog}
          onConfirm={() => handleDelete(() => setIsDeleteDialogOpen(false))}
        />
      )}

      {isQuoteDialogOpen && (
        <QuoteThreadDialog
          open={isQuoteDialogOpen}
          onOpenChange={setIsQuoteDialogOpen}
          quotedThread={{
            id,
            publicId,
            text,
            media,
            createdAt,
            isUnavailable: false,
            author,
          }}
        />
      )}
    </>
  );
};

export default ThreadCard;
