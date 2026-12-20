"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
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
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [isLiked, setIsLiked] = useState(initialIsLiked);
  const [isPending, startTransition] = useTransition();
  const [isLikePending, startLikeTransition] = useTransition();

  const avatar = author.image || "/assets/profile.svg";
  const isOwner = Boolean(currentUserId) && authorId === currentUserId;
  const isGuest = !currentUserId;
  const profileUrl = `/@${author.username}`;
  const threadUrl = `${profileUrl}/thread/${publicId}`;

  const openDeleteDialog = () => {
    if (isPending) return;

    setErrorMessage("");
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = () => {
    if (isPending) return;

    setErrorMessage("");

    startTransition(async () => {
      try {
        const result = await deleteThread(id);

        if (!result.success) {
          const message =
            result.message ??
            `Unable to delete ${isReply ? "reply" : "thread"}. Please try again.`;

          setErrorMessage(message);
          toast.error(
            isReply ? "Unable to delete reply." : "Unable to delete thread.",
          );
          return;
        }

        setIsDeleteDialogOpen(false);

        toast.success(
          isReply
            ? "Reply deleted successfully."
            : "Thread deleted successfully.",
        );

        if (pathname === threadUrl || pathname === `/thread/${id}`) {
          router.push("/");
        } else {
          router.refresh();
        }
      } catch {
        const message = `Unable to delete ${isReply ? "reply" : "thread"}. Please try again.`;

        setErrorMessage(message);
        toast.error(
          isReply ? "Unable to delete reply." : "Unable to delete thread.",
        );
      }
    });
  };

  const handleLike = () => {
    if (isGuest || isLikePending) return;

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
              dateTime={new Date(createdAt).toISOString()}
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
                disabled={isPending}
                className="ml-auto h-auto px-2 py-1 text-small-regular text-red-500 hover:bg-transparent hover:text-red-400"
              >
                Delete
              </Button>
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
              disabled={isGuest || isLikePending}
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

      <AlertDialog
        open={isDeleteDialogOpen}
        onOpenChange={(open) => {
          if (!isPending) {
            setIsDeleteDialogOpen(open);
          }
        }}
      >
        <AlertDialogContent className="border-dark-4 bg-dark-2 text-light-1">
          <AlertDialogHeader className="text-center sm:text-center">
            <AlertDialogTitle className="text-light-1">
              {isReply ? "Delete this reply?" : "Delete this thread?"}
            </AlertDialogTitle>

            <AlertDialogDescription className="text-gray-400">
              {isReply
                ? "This reply will be permanently deleted. The parent thread and other replies will remain."
                : "This thread and all its replies will be permanently deleted. This action cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {errorMessage && (
            <p role="alert" className="text-center text-sm text-red-500">
              {errorMessage}
            </p>
          )}

          <AlertDialogFooter className="gap-2 sm:justify-center">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              className="border-dark-4 bg-dark-2 text-light-1 hover:bg-dark-3 hover:text-light-1"
              onClick={() => {
                setErrorMessage("");
                setIsDeleteDialogOpen(false);
              }}
            >
              No
            </Button>

            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleDelete}
            >
              {isPending
                ? "Deleting..."
                : isReply
                  ? "Yes, delete reply"
                  : "Yes, delete thread"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ThreadCard;
