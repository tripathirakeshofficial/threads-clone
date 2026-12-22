"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useThreadActions } from "@/hooks/useThreadActions";
import { formatRelativeTime } from "@/lib/utils";

// Lazy-load the confirmation modal so Radix AlertDialog isn't bundled on every feed card
const DeleteThreadDialog = dynamic(
  () => import("@/components/threads/DeleteThreadDialog"),
  { ssr: false },
);

export interface ThreadCardMedia {
  url: string;
  key: string;
}

interface ThreadCardProps {
  id: string;
  publicId: string;
  isReply: boolean;
  text: string;
  media?: ThreadCardMedia[];
  createdAt: Date | string;
  authorId: string;
  currentUserId: string;
  likeCount: number;
  isLiked: boolean;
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
  createdAt,
  authorId,
  currentUserId,
  likeCount: initialLikeCount,
  isLiked: initialIsLiked,
  author,
}: ThreadCardProps) => {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const avatar = author.image || "/assets/profile.svg";
  const isOwner = Boolean(currentUserId) && authorId === currentUserId;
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
    isDeletePending,
    isLikePending,
    handleLike,
    handleDelete,
  } = useThreadActions({
    id,
    isReply,
    isGuest,
    threadUrl,
    initialLikeCount,
    initialIsLiked,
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

            {isOwner && (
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

          {hasText &&
            (isReply ? (
              <p className="thread-card_text">{text}</p>
            ) : (
              <Link
                href={threadUrl}
                className="thread-card_text hover:underline"
              >
                {text}
              </Link>
            ))}

          {hasMedia &&
            (isReply ? (
              mediaGrid
            ) : (
              <Link href={threadUrl} className="block">
                {mediaGrid}
              </Link>
            ))}

          <div className="mt-3 flex items-center gap-2">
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
              className={`flex items-center gap-1 text-small-regular transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                isLiked
                  ? "text-red-500 hover:text-red-400"
                  : "text-gray-500 hover:text-red-400"
              }`}
            >
              <span aria-hidden="true" className="text-lg leading-none">
                {isLiked ? "♥" : "♡"}
              </span>
              <span>{likeCount}</span>
            </button>
          </div>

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
    </>
  );
};

export default ThreadCard;
