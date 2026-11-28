"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteThread } from "@/lib/actions/thread.actions";
import { formatRelativeTime } from "@/lib/utils";

interface ThreadCardProps {
  id: string;
  text: string;
  createdAt: Date | string;
  authorId: string;
  currentUserId: string;
  author: {
    name: string;
    username: string;
    image: string;
  };
}

const ThreadCard = ({
  id,
  text,
  createdAt,
  authorId,
  currentUserId,
  author,
}: ThreadCardProps) => {
  const router = useRouter();
  const pathname = usePathname();

  const [errorMessage, setErrorMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  const avatar = author.image || "/assets/profile.svg";
  const isOwner = authorId === currentUserId;

  const handleDelete = () => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this thread? This action cannot be undone.",
    );

    if (!confirmed) return;

    setErrorMessage("");

    startTransition(async () => {
      const result = await deleteThread(id);

      if (!result.success) {
        setErrorMessage(result.message);
        return;
      }

      if (pathname === `/thread/${id}`) {
        router.push("/");
      } else {
        router.refresh();
      }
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

        <Link
          href={`/thread/${id}`}
          className="thread-card_text hover:underline"
        >
          {text}
        </Link>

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
