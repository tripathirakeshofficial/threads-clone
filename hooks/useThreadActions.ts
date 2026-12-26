import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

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
  canRepostOrQuote?: boolean;
}

/**
 * Manages optimistic like/unlike and repost/unrepost mutations (with full rollback on failure)
 * and thread/reply deletion with route-aware navigation.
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
  canRepostOrQuote = true,
}: UseThreadActionsParams) => {
  const router = useRouter();
  const pathname = usePathname();

  const [errorMessage, setErrorMessage] = useState("");
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [isLiked, setIsLiked] = useState(initialIsLiked);
  const [repostCount, setRepostCount] = useState(initialRepostCount);
  const [isReposted, setIsReposted] = useState(initialIsReposted);
  const [isDeletePending, startDeleteTransition] = useTransition();
  const [isLikePending, setIsLikePending] = useState(false);
  const [isRepostPending, setIsRepostPending] = useState(false);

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

  const handleLike = () => {
    if (isGuest || isLikePending) return;

    setErrorMessage("");

    const previousIsLiked = isLiked;
    const previousLikeCount = likeCount;
    const nextIsLiked = !previousIsLiked;

    // Optimistically update UI before the server action resolves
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

    // Optimistically update UI before the server action resolves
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
    isDeletePending,
    isLikePending,
    isRepostPending,
    handleLike,
    handleRepost,
    handleDelete,
  };
};
