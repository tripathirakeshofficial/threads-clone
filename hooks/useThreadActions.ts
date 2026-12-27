import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  bookmarkThread,
  unbookmarkThread,
} from "@/lib/actions/bookmark.actions";
import { likeThread, unlikeThread } from "@/lib/actions/like.actions";
import { repostThread, unrepostThread } from "@/lib/actions/repost.actions";
import { deleteThread } from "@/lib/actions/thread.actions";

interface UseThreadActionsParams {
  id: string;
  isReply: boolean;
  isGuest: boolean;
  threadUrl: string;
  initialLikeCount: number;
  initialIsLiked: boolean;
  initialRepostCount?: number;
  initialIsReposted?: boolean;
  initialIsBookmarked?: boolean;
  canRepostOrQuote?: boolean;
}

/**
 * Manages optimistic like/unlike, repost/unrepost, and bookmark/unbookmark
 * mutations (with full rollback on failure) and thread/reply deletion.
 */
export const useThreadActions = ({
  id,
  isReply,
  isGuest,
  threadUrl,
  initialLikeCount,
  initialIsLiked,
  initialRepostCount = 0,
  initialIsReposted = false,
  initialIsBookmarked = false,
  canRepostOrQuote = true,
}: UseThreadActionsParams) => {
  const router = useRouter();
  const pathname = usePathname();

  const [errorMessage, setErrorMessage] = useState("");
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [isLiked, setIsLiked] = useState(initialIsLiked);
  const [repostCount, setRepostCount] = useState(initialRepostCount);
  const [isReposted, setIsReposted] = useState(initialIsReposted);
  const [isBookmarked, setIsBookmarked] = useState(initialIsBookmarked);
  const [isDeletePending, startDeleteTransition] = useTransition();
  const [isLikePending, setIsLikePending] = useState(false);
  const [isRepostPending, setIsRepostPending] = useState(false);
  const [isBookmarkPending, setIsBookmarkPending] = useState(false);

  useEffect(() => {
    setLikeCount(initialLikeCount);
  }, [initialLikeCount]);

  useEffect(() => {
    setIsLiked(initialIsLiked);
  }, [initialIsLiked]);

  useEffect(() => {
    setRepostCount(initialRepostCount);
  }, [initialRepostCount]);

  useEffect(() => {
    setIsReposted(initialIsReposted);
  }, [initialIsReposted]);

  useEffect(() => {
    setIsBookmarked(initialIsBookmarked);
  }, [initialIsBookmarked]);

  const handleLike = () => {
    if (isGuest || isLikePending) return;

    setErrorMessage("");

    const previousIsLiked = isLiked;
    const previousLikeCount = likeCount;
    const nextIsLiked = !previousIsLiked;

    setIsLiked(nextIsLiked);
    setLikeCount(Math.max(0, previousLikeCount + (nextIsLiked ? 1 : -1)));
    setIsLikePending(true);

    void (async () => {
      try {
        const action = nextIsLiked ? likeThread : unlikeThread;
        const result = await action(id);

        if (!result.success) {
          setIsLiked(previousIsLiked);
          setLikeCount(previousLikeCount);
          setErrorMessage(
            result.message ?? "Unable to update the like. Please try again.",
          );
          return;
        }

        router.refresh();
      } catch {
        setIsLiked(previousIsLiked);
        setLikeCount(previousLikeCount);
        setErrorMessage("Unable to update the like. Please try again.");
      } finally {
        setIsLikePending(false);
      }
    })();
  };

  const handleRepost = () => {
    if (isGuest || isRepostPending) return;
    if (!isReposted && !canRepostOrQuote) return;

    setErrorMessage("");

    const previousIsReposted = isReposted;
    const previousRepostCount = repostCount;
    const nextIsReposted = !previousIsReposted;

    setIsReposted(nextIsReposted);
    setRepostCount(
      Math.max(0, previousRepostCount + (nextIsReposted ? 1 : -1)),
    );
    setIsRepostPending(true);

    void (async () => {
      try {
        const action = nextIsReposted ? repostThread : unrepostThread;
        const result = await action(id);

        if (!result.success) {
          setIsReposted(previousIsReposted);
          setRepostCount(previousRepostCount);
          setErrorMessage(
            result.message ?? "Unable to update repost. Please try again.",
          );
          return;
        }

        toast.success(nextIsReposted ? "Reposted." : "Repost removed.");
        router.refresh();
      } catch {
        setIsReposted(previousIsReposted);
        setRepostCount(previousRepostCount);
        setErrorMessage("Unable to update repost. Please try again.");
      } finally {
        setIsRepostPending(false);
      }
    })();
  };

  const handleBookmark = () => {
    if (isGuest || isBookmarkPending) return;

    setErrorMessage("");

    const previousIsBookmarked = isBookmarked;
    const nextIsBookmarked = !previousIsBookmarked;

    setIsBookmarked(nextIsBookmarked);
    setIsBookmarkPending(true);

    void (async () => {
      try {
        const action = nextIsBookmarked ? bookmarkThread : unbookmarkThread;
        const result = await action(id);

        if (!result.success) {
          setIsBookmarked(previousIsBookmarked);
          setErrorMessage(
            result.message ??
              "Unable to update saved status. Please try again.",
          );
          return;
        }

        toast.success(
          nextIsBookmarked ? "Saved to bookmarks." : "Removed from saved.",
        );
        router.refresh();
      } catch {
        setIsBookmarked(previousIsBookmarked);
        setErrorMessage("Unable to update saved status. Please try again.");
      } finally {
        setIsBookmarkPending(false);
      }
    })();
  };

  const handleDelete = (onSuccess: () => void) => {
    if (isDeletePending) return;

    setErrorMessage("");

    startDeleteTransition(async () => {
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

        onSuccess();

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

  return {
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
  };
};
