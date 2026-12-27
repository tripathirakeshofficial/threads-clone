"use client";

import {
  Bookmark,
  Clock,
  Heart,
  Lock,
  MessageCircle,
  Plus,
  Quote,
  Repeat2,
  Send,
  User,
  UserCheck,
  UserPlus,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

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
import type { FollowStatus } from "@/database/models/follow.model";
import { useThreadActions } from "@/hooks/useThreadActions";
import { toggleFollowAction } from "@/lib/actions/follow.actions";
import { startDirectConversationAction } from "@/lib/actions/message.actions";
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
  visibility?: "public" | "private";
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
  showCommunityTag?: boolean;
  likeCount: number;
  isLiked: boolean;
  repostCount?: number;
  quoteCount?: number;
  isReposted?: boolean;
  isBookmarked?: boolean;
  canRepostOrQuote?: boolean;
  hideCounts?: boolean;
  followStatus?: FollowStatus | "none";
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
  showCommunityTag = true,
  likeCount: initialLikeCount,
  isLiked: initialIsLiked,
  repostCount: initialRepostCount = 0,
  quoteCount = 0,
  isReposted: initialIsReposted = false,
  isBookmarked: initialIsBookmarked = false,
  canRepostOrQuote = !isReply,
  hideCounts = false,
  followStatus: initialFollowStatus = "active",
  replyCount = 0,
  latestReply = null,
  quotedThread = null,
  repostedBy = null,
  onReplyClick,
  author,
}: ThreadCardProps) => {
  const router = useRouter();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isRepostMenuOpen, setIsRepostMenuOpen] = useState(false);
  const [isQuoteDialogOpen, setIsQuoteDialogOpen] = useState(false);
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const [followStatus, setFollowStatus] = useState<FollowStatus | "none">(
    initialFollowStatus,
  );
  const [isFollowPending, startFollowTransition] = useTransition();
  const [isMessagePending, startMessageTransition] = useTransition();

  const avatar = author.image || "/assets/profile.svg";
  const isOwner = Boolean(currentUserId) && authorId === currentUserId;
  const showDelete = isOwner || canDelete;
  const isGuest = !currentUserId;
  const showFollowBadge = !isGuest && !isOwner && followStatus === "none";
  const showMessageButton = !isGuest && !isOwner && Boolean(authorId);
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
    isBookmarked,
    isDeletePending,
    isLikePending,
    isRepostPending,
    isBookmarkPending,
    handleLike,
    handleRepost,
    handleBookmark,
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
    initialIsBookmarked,
    canRepostOrQuote,
  });

  const handleFollowAction = () => {
    if (isGuest || isOwner || isFollowPending) return;

    const previousStatus = followStatus;
    setFollowStatus("active");
    setIsAvatarMenuOpen(false);

    startFollowTransition(async () => {
      try {
        const result = await toggleFollowAction(authorId);
        if (!result || !result.success) {
          setFollowStatus(previousStatus);
          toast.error(result?.message || "Unable to update follow status.");
          return;
        }

        const nextStatus: FollowStatus | "none" = result.status ?? "active";
        setFollowStatus(nextStatus);
        toast.success(
          nextStatus === "pending"
            ? `Follow request sent to @${author.username}`
            : `Following @${author.username}`,
        );
        router.refresh();
      } catch {
        setFollowStatus(previousStatus);
        toast.error("Unable to update follow status.");
      }
    });
  };

  const handleOpenConversation = () => {
    if (!showMessageButton || isMessagePending) return;

    startMessageTransition(async () => {
      try {
        const result = await startDirectConversationAction(authorId);
        if (!result.success || !result.conversationId) {
          toast.error(result.message || "Unable to open conversation.");
          return;
        }

        router.push(`/conversations/${result.conversationId}`);
      } catch {
        toast.error("Unable to open conversation.");
      }
    });
  };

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

  const renderFollowIconAndLabel = () => {
    if (followStatus === "pending") {
      return (
        <>
          <Clock className="size-4" aria-hidden="true" />
          <span>Requested</span>
        </>
      );
    }

    if (followStatus === "active") {
      return (
        <>
          <UserCheck className="size-4 text-emerald-400" aria-hidden="true" />
          <span>Following</span>
        </>
      );
    }

    return (
      <>
        <UserPlus className="size-4" aria-hidden="true" />
        <span>Follow</span>
      </>
    );
  };

  return (
    <>
      <article id={id} className="thread-card">
        <div className="relative size-10 shrink-0 self-start">
          <Link href={profileUrl} aria-label={`${author.name}'s profile`}>
            <Image
              src={avatar}
              alt={`${author.name}'s profile picture`}
              width={40}
              height={40}
              className="thread-card_avatar"
            />
          </Link>

          {showFollowBadge && (
            <Popover open={isAvatarMenuOpen} onOpenChange={setIsAvatarMenuOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                  }}
                  aria-label={`Follow or view ${author.name}'s profile`}
                  className="absolute -bottom-0.5 -right-0.5 z-10 flex size-5 items-center justify-center rounded-full border-2 border-dark-1 bg-light-1 text-dark-1 shadow-sm transition-transform hover:scale-105"
                >
                  <Plus className="size-3 stroke-[2.5]" aria-hidden="true" />
                </button>
              </PopoverTrigger>

              <PopoverContent
                align="start"
                sideOffset={6}
                className="w-44 border-dark-4 bg-dark-2 p-1.5 text-light-1"
              >
                <button
                  type="button"
                  disabled={isFollowPending}
                  onClick={handleFollowAction}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-small-medium transition-colors hover:bg-dark-3 disabled:opacity-50"
                >
                  {renderFollowIconAndLabel()}
                </button>

                <Link
                  href={profileUrl}
                  onClick={() => setIsAvatarMenuOpen(false)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-small-medium transition-colors hover:bg-dark-3"
                >
                  <User className="size-4" aria-hidden="true" />
                  <span>Visit profile</span>
                </Link>
              </PopoverContent>
            </Popover>
          )}
        </div>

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

          <div className="thread-card_header flex-nowrap items-center gap-1.5">
            <Link
              href={profileUrl}
              className="shrink-0 text-small-semibold text-light-1"
            >
              {author.name}
            </Link>

            <span className="shrink-0 text-small-regular text-gray-500">
              @{author.username}
            </span>

            <span className="shrink-0 text-small-regular text-gray-500">·</span>

            <time
              dateTime={isoDate}
              className="shrink-0 text-small-regular text-gray-500"
              suppressHydrationWarning
            >
              {formatRelativeTime(createdAt)}
            </time>

            {showCommunityTag && community && (
              <Link
                href={`/communities/${community.publicId}`}
                className="inline-flex max-w-[140px] shrink-0 items-center gap-1 rounded-full border border-light-4/25 bg-dark-4/90 px-2.5 py-0.5 text-xs font-medium text-light-1 shadow-xs transition hover:border-light-4/45 hover:bg-dark-4"
                title={
                  community.visibility === "private"
                    ? `${community.name} (Private community)`
                    : community.name
                }
              >
                <span className="truncate">{community.name}</span>
                {community.visibility === "private" && (
                  <Lock
                    className="size-3 shrink-0 text-light-3"
                    aria-label="Private community"
                  />
                )}
              </Link>
            )}

            {showDelete && (
              <Button
                type="button"
                variant="ghost"
                onClick={openDeleteDialog}
                disabled={isDeletePending}
                className="ml-auto h-auto shrink-0 px-2 py-1 text-small-regular text-red-500 hover:bg-transparent hover:text-red-400"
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
                threadHref={threadUrl}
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

            {showMessageButton && (
              <button
                type="button"
                onClick={handleOpenConversation}
                disabled={isMessagePending}
                aria-label={`Message @${author.username}`}
                className="inline-flex h-5 items-center leading-none text-gray-500 transition-colors hover:text-light-1 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send
                  strokeWidth={1.75}
                  className="size-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}

            <button
              type="button"
              onClick={handleBookmark}
              disabled={isGuest}
              aria-disabled={isBookmarkPending}
              aria-label={
                isGuest
                  ? "Sign in to bookmark this thread"
                  : isBookmarked
                    ? "Remove bookmark"
                    : "Bookmark thread"
              }
              aria-pressed={isBookmarked}
              className={`inline-flex h-5 items-center leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                isBookmarked
                  ? "text-amber-400 hover:text-amber-300"
                  : "text-gray-500 hover:text-light-1"
              }`}
            >
              <Bookmark
                strokeWidth={1.75}
                className={`size-4 shrink-0 ${isBookmarked ? "fill-current" : ""}`}
                aria-hidden="true"
              />
            </button>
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
