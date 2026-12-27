"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import ThreadCard from "@/components/threads/ThreadCard";
import type { FeedCursor } from "@/database/actions/thread.actions";
import {
  fetchMoreCommunityThreads,
  fetchMoreFeedThreads,
} from "@/lib/actions/thread.actions";
import type { buildThreadCardData } from "@/lib/utils/thread.utils";

type FeedThreadItem = Awaited<ReturnType<typeof buildThreadCardData>>[number];

interface InfiniteThreadFeedProps {
  initialThreads: FeedThreadItem[];
  initialNextCursor: FeedCursor | null;
  initialHasMore: boolean;
  pageSize?: number;
  communityId?: string;
  canDelete?: boolean;
  emptyMessage?: string;
}

const InfiniteThreadFeed = ({
  initialThreads,
  initialNextCursor,
  initialHasMore,
  pageSize = 10,
  communityId,
  canDelete,
  emptyMessage = "No threads yet. Be the first to post!",
}: InfiniteThreadFeedProps) => {
  const [threads, setThreads] = useState<FeedThreadItem[]>(initialThreads);
  const [nextCursor, setNextCursor] = useState<FeedCursor | null>(
    initialNextCursor,
  );
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [isLoading, setIsLoading] = useState(false);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isFetchingRef = useRef(false);

  // Sync with fresh server data when a thread is posted or deleted.
  useEffect(() => {
    setThreads(initialThreads);
    setNextCursor(initialNextCursor);
    setHasMore(initialHasMore);
  }, [initialThreads, initialNextCursor, initialHasMore]);

  const loadMore = useCallback(async () => {
    if (isFetchingRef.current || !hasMore || !nextCursor) return;

    isFetchingRef.current = true;
    setIsLoading(true);

    try {
      const result = communityId
        ? await fetchMoreCommunityThreads(communityId, nextCursor, pageSize)
        : await fetchMoreFeedThreads(nextCursor, pageSize);

      if (!result.success) {
        setHasMore(false);
        return;
      }

      setThreads((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueIncoming = result.threads.filter(
          (item) => !seen.has(item.id),
        );
        return [...prev, ...uniqueIncoming];
      });

      setNextCursor(result.nextCursor);
      setHasMore(result.hasMore);
    } finally {
      isFetchingRef.current = false;
      setIsLoading(false);
    }
  }, [communityId, hasMore, nextCursor, pageSize]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: "250px" },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  if (threads.length === 0) {
    return <p className="no-result py-10">{emptyMessage}</p>;
  }

  return (
    <div className="mt-1 flex flex-col">
      {threads.map((thread) => (
        <ThreadCard
          key={thread.id}
          {...thread}
          canDelete={canDelete}
          showCommunityTag={!communityId}
        />
      ))}

      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex items-center justify-center py-6"
        >
          {isLoading && (
            <span className="text-small-regular text-light-3">
              Loading more threads...
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default InfiniteThreadFeed;
