"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { likeThread, unlikeThread } from "@/lib/actions/like.actions";
import { deleteThread } from "@/lib/actions/thread.actions";
import { formatRelativeTime } from "@/lib/utils";

interface ThreadCardProps {
  id: string;
  publicId: string;
  isReply: boolean;
  text: string;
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
  createdAt,
  authorId,
  currentUserId,
  likeCount: initialLikeCount,
  isLiked: initialIsLiked,
  author,
}: ThreadCardProps) => {
  const router = useRouter();
  const pathname = usePathname();

  const [errorMessage, setErrorMessage] = useState("");
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [isLiked, setIsLiked] = useState(initialIsLiked);
  const [isPending, startTransition] = useTransition();
  const [isLikePending, startLikeTransition] = useTransition();

  const avatar = author.image || "/assets/profile.svg";
  const isOwner = authorId === currentUserId;
  const threadUrl = `/@${author.username}/thread/${publicId}`;

  const handleDelete = () => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this thread? This action cannot be undone.",
    );

    if (!confirmed) return;

    setErrorMessage("");

    startTransition(async () => {
      const result = await deleteThread(id);

      if (!result.success) {
        setErrorMessage(
          result.message ?? "Unable to delete the thread. Please try again.",
        );
        return;
      }

      if (pathname === threadUrl || pathname === `/thread/${id}`) {
        router.push("/");
      } else {
        router.refresh();
      }
    });
  };

  const handleLike = () => {
    if (isLikePending) return;

    setErrorMessage("");

    const nextIsLiked = !isLiked;

    setIsLiked(nextIsLiked);
    setLikeCount((count) => Math.max(0, count + (nextIsLiked ? 1 : -1)));

    startLikeTransition(async () => {
      const action = nextIsLiked ? likeThread : unlikeThread;
      const result = await action(id);

      if (!result.success) {
        setIsLiked(!nextIsLiked);
        setLikeCount((count) => Math.max(0, count + (nextIsLiked ? -1 : 1)));
        setErrorMessage(
          result.message ?? "Unable to update the like. Please try again.",
        );
        return;
      }

      router.refresh();
    });
  };

  return (
    <article id={id} className="thread-card">
      <Link
        href={`/profile/${author.username}`}
        aria-label={`${author.name}'s profile`}
      >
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
            href={`/profile/${author.username}`}
            className="text-small-semibold text-light-1"
          >
            {author.name}
          </Link>

          <span className="text-small-regular text-gray-500">
            @{author.username}
          </span>

          <span className="text-small-regular text-gray-500">·</span>

          <time
            dateTime={new Date(createdAt).toISOString()}
            className="text-small-regular text-gray-500"
          >
            {formatRelativeTime(createdAt)}
          </time>

          {isOwner && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isPending}
              className="ml-auto text-small-regular text-red-500 transition-colors hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? "Deleting..." : "Delete"}
            </button>
          )}
        </div>

        {isReply ? (
          <p className="thread-card_text">{text}</p>
        ) : (
          <Link href={threadUrl} className="thread-card_text hover:underline">
            {text}
          </Link>
        )}

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleLike}
            disabled={isLikePending}
            aria-label={isLiked ? "Unlike thread" : "Like thread"}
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

        {errorMessage && (
          <p role="alert" className="text-small-regular text-red-500">
            {errorMessage}
          </p>
        )}
      </div>
    </article>
  );
};

export default ThreadCard;
