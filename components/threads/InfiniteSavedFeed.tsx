"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import ThreadCard from "@/components/threads/ThreadCard";
import type { FeedCursor } from "@/database/actions/thread.actions";
import { fetchMoreBookmarkedThreads } from "@/lib/actions/bookmark.actions";
import type { buildThreadCardData } from "@/lib/utils/thread.utils";

type FeedThreadItem = Awaited<ReturnType<typeof buildThreadCardData>>[number];

interface InfiniteSavedFeedProps {
  initialThreads: FeedThreadItem[];
  initialNextCursor: FeedCursor | null;
  initialHasMore: boolean;
  pageSize?: number;
  emptyMessage?: string;
}

const InfiniteSavedFeed = ({
  initialThreads,
  initialNextCursor,
  initialHasMore,
  pageSize = 10,
  emptyMessage = "You haven't saved any threads yet.",
}: InfiniteSavedFeedProps) => {
  const [threads, setThreads] = useState<FeedThreadItem[]>(initialThreads);
  const [nextCursor, setNextCursor] = useState<FeedCursor | null>(
    initialNextCursor,
  );
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [isLoading, setIsLoading] = useState(false);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isFetchingRef = useRef(false);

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
      const result = await fetchMoreBookmarkedThreads(nextCursor, pageSize);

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
  }, [hasMore, nextCursor, pageSize]);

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
        <ThreadCard key={thread.id} {...thread} showCommunityTag={true} />
      ))}

      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex items-center justify-center py-6"
        >
          {isLoading && (
            <span className="text-small-regular text-light-3">
              Loading more saved threads...
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default InfiniteSavedFeed;
