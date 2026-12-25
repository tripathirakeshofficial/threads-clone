"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type {
  ActivityFeedResult,
  ActivityFilter,
  ActivityItem,
} from "@/database/actions/activity.actions";
import {
  fetchActivityFeedAction,
  markActivityAsReadAction,
  markActivityItemAsReadAction,
  respondToActivityCommunityRequestAction,
  respondToActivityFollowRequestAction,
} from "@/lib/actions/activity.actions";

export const ACTIVITY_READ_EVENT = "threads:activity-read";

interface ActivityFeedClientProps {
  initialFeed: ActivityFeedResult;
  initialFilter?: ActivityFilter;
  initialReadActivityIds?: string[];
}

const FILTER_TABS: { key: ActivityFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "follows", label: "Follows" },
  { key: "likes", label: "Likes" },
  { key: "replies", label: "Replies" },
  { key: "mentions", label: "Mentions" },
  { key: "communities", label: "Communities" },
];

const formatRelativeTime = (isoDate: string): string => {
  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) return "";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return `${diffSeconds}s`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d`;
  return new Date(isoDate).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
};

const describeActivity = (item: ActivityItem): string => {
  switch (item.type) {
    case "follow_request":
      return "requested to follow you";
    case "follow_accepted":
      return "started following you";
    case "like":
      return "liked your thread";
    case "reply":
      return "replied to your thread";
    case "mention":
      return "mentioned you";
    case "community_request":
      return `requested to join ${item.community?.name ?? "your community"}`;
    case "community_approved":
      return `approved your request to join ${item.community?.name ?? "a community"}`;
  }
};

const ActivityFeedClient = ({
  initialFeed,
  initialFilter = "all",
  initialReadActivityIds = [],
}: ActivityFeedClientProps) => {
  const router = useRouter();
  const [activeFilter, setActiveFilter] =
    useState<ActivityFilter>(initialFilter);
  const [items, setItems] = useState<ActivityItem[]>(initialFeed.items);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialFeed.nextCursor,
  );
  const [hasMore, setHasMore] = useState<boolean>(initialFeed.hasMore);
  const [readIds, setReadIds] = useState<Set<string>>(
    () => new Set(initialReadActivityIds),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resolvedActions, setResolvedActions] = useState<
    Record<string, "approved" | "declined">
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const [isFilterPending, startFilterTransition] = useTransition();
  const [isMorePending, startMoreTransition] = useTransition();
  const [isMarkingAll, startMarkAllTransition] = useTransition();

  const hasUnreadItems = items.some((item) => !readIds.has(item.id));

  const handleMarkItemRead = (activityId: string) => {
    if (readIds.has(activityId)) return;

    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(activityId);
      return next;
    });

    window.dispatchEvent(
      new CustomEvent(ACTIVITY_READ_EVENT, { detail: { delta: -1 } }),
    );

    void markActivityItemAsReadAction(activityId).then((res) => {
      if (res.ok) {
        window.dispatchEvent(
          new CustomEvent(ACTIVITY_READ_EVENT, {
            detail: { unreadCount: res.unreadCount },
          }),
        );
        router.refresh();
      } else {
        setReadIds((prev) => {
          const next = new Set(prev);
          next.delete(activityId);
          return next;
        });
        window.dispatchEvent(
          new CustomEvent(ACTIVITY_READ_EVENT, { detail: { delta: 1 } }),
        );
        setErrorMessage(res.error);
      }
    });
  };

  const handleMarkAllAsRead = () => {
    if (!hasUnreadItems || isMarkingAll) return;
    setErrorMessage(null);

    startMarkAllTransition(async () => {
      const result = await markActivityAsReadAction();
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setReadIds((prev) => {
        const next = new Set(prev);
        for (const item of items) {
          next.add(item.id);
        }
        return next;
      });

      window.dispatchEvent(
        new CustomEvent(ACTIVITY_READ_EVENT, { detail: { unreadCount: 0 } }),
      );
      router.refresh();
    });
  };

  const handleFilterChange = (filter: ActivityFilter) => {
    if (filter === activeFilter) return;
    setActiveFilter(filter);
    setErrorMessage(null);

    startFilterTransition(async () => {
      const result = await fetchActivityFeedAction({ filter, limit: 20 });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      setItems(result.data.items);
      setNextCursor(result.data.nextCursor);
      setHasMore(result.data.hasMore);
    });
  };

  const handleLoadMore = () => {
    if (!hasMore || !nextCursor || isMorePending) return;
    setErrorMessage(null);

    startMoreTransition(async () => {
      const result = await fetchActivityFeedAction({
        filter: activeFilter,
        cursor: nextCursor,
        limit: 20,
      });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setItems((prev) => {
        const seen = new Set(prev.map((entry) => entry.id));
        const merged = [...prev];
        for (const entry of result.data.items) {
          if (!seen.has(entry.id)) {
            seen.add(entry.id);
            merged.push(entry);
          }
        }
        return merged;
      });
      setNextCursor(result.data.nextCursor);
      setHasMore(result.data.hasMore);
    });
  };

  const handleFollowAction = async (
    item: ActivityItem,
    action: "approve" | "decline",
  ) => {
    if (!item.followContext || busyId) return;
    setBusyId(item.id);
    setErrorMessage(null);

    try {
      const result = await respondToActivityFollowRequestAction(
        item.followContext.followerId,
        action,
      );
      if (!result.ok) {
        setErrorMessage(result.error ?? "Failed to update follow request.");
        return;
      }
      setResolvedActions((prev) => ({
        ...prev,
        [item.id]: action === "approve" ? "approved" : "declined",
      }));
      handleMarkItemRead(item.id);
    } finally {
      setBusyId(null);
    }
  };

  const handleCommunityAction = async (
    item: ActivityItem,
    action: "approve" | "decline",
  ) => {
    if (!item.communityRequestContext || busyId) return;
    setBusyId(item.id);
    setErrorMessage(null);

    try {
      const result = await respondToActivityCommunityRequestAction(
        item.communityRequestContext.communityId,
        item.communityRequestContext.requesterId,
        action,
      );
      if (!result.ok) {
        setErrorMessage(result.error ?? "Failed to update community request.");
        return;
      }
      setResolvedActions((prev) => ({
        ...prev,
        [item.id]: action === "approve" ? "approved" : "declined",
      }));
      handleMarkItemRead(item.id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dark-4 pb-3">
        <div
          role="tablist"
          aria-label="Activity filters"
          className="flex flex-wrap gap-2"
        >
          {FILTER_TABS.map((tab) => {
            const isSelected = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleFilterChange(tab.key)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-small-medium transition-colors ${
                  isSelected
                    ? "bg-primary-500 text-white"
                    : "bg-dark-3 text-light-2 hover:bg-dark-4"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!hasUnreadItems || isMarkingAll}
          onClick={handleMarkAllAsRead}
          className="cursor-pointer rounded-lg border border-dark-4 bg-dark-2 px-3 py-1.5 text-tiny-semibold text-light-2 transition-colors hover:bg-dark-3 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isMarkingAll ? "Marking..." : "Mark all as read"}
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-small-regular text-red-300"
        >
          {errorMessage}
        </div>
      )}

      {isFilterPending ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-20 animate-pulse rounded-xl border border-dark-4 bg-dark-2"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dark-4 bg-dark-2 px-6 py-12 text-center">
          <p className="text-base-semibold text-light-1">No activity yet</p>
          <p className="mt-1 text-small-regular text-light-4">
            Follows, likes, replies, mentions, and community updates will show
            up here.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((item) => {
            const resolvedState = resolvedActions[item.id];
            const isBusy = busyId === item.id;
            const unread = !readIds.has(item.id);

            return (
              <li
                key={item.id}
                data-unread={unread ? "true" : "false"}
                className={`relative flex flex-col gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  unread
                    ? "border-primary-500/45 bg-primary-500/10 hover:bg-primary-500/15"
                    : "border-dark-4 bg-dark-2 hover:bg-dark-3/70"
                }`}
              >
                {item.targetUrl && (
                  <Link
                    href={item.targetUrl}
                    onClick={() => handleMarkItemRead(item.id)}
                    aria-label={`${item.actor.name} ${describeActivity(item)}`}
                    className="absolute inset-0 z-0 rounded-xl"
                  />
                )}

                <div className="pointer-events-none relative z-10 flex min-w-0 items-start gap-3">
                  <Link
                    href={`/@${item.actor.username}`}
                    onClick={() => handleMarkItemRead(item.id)}
                    className="pointer-events-auto shrink-0"
                  >
                    <Image
                      src={item.actor.image || "/assets/user.svg"}
                      alt={item.actor.name}
                      width={38}
                      height={38}
                      className="h-9 w-9 rounded-full object-cover"
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <p className="text-small-regular text-light-2">
                      <Link
                        href={`/@${item.actor.username}`}
                        onClick={() => handleMarkItemRead(item.id)}
                        className="pointer-events-auto font-semibold text-light-1 hover:underline"
                      >
                        {item.actor.name}
                      </Link>{" "}
                      <span>{describeActivity(item)}</span>
                      <span className="ml-2 inline-flex items-center gap-1.5 text-tiny-medium text-light-4">
                        {formatRelativeTime(item.createdAt)}
                        {unread && (
                          <span
                            aria-label="Unread"
                            className="inline-block h-2 w-2 rounded-full bg-primary-500"
                          />
                        )}
                      </span>
                    </p>

                    {item.previewText && (
                      <p
                        className={`mt-1 truncate text-subtle-medium ${
                          unread ? "text-light-2" : "text-light-3"
                        }`}
                      >
                        {item.previewText}
                      </p>
                    )}

                    {!item.previewText && item.targetUrl && (
                      <span className="mt-1 inline-block text-tiny-medium text-primary-500">
                        View details
                      </span>
                    )}
                  </div>
                </div>

                {item.type === "follow_request" && item.followContext && (
                  <div className="relative z-10 flex shrink-0 items-center gap-2 self-end sm:self-center">
                    {resolvedState ? (
                      <span className="rounded-full bg-dark-3 px-3 py-1 text-tiny-medium capitalize text-light-3">
                        {resolvedState}
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleFollowAction(item, "approve")}
                          className="cursor-pointer rounded-lg bg-primary-500 px-3 py-1.5 text-tiny-semibold text-white hover:bg-primary-500/90 disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleFollowAction(item, "decline")}
                          className="cursor-pointer rounded-lg border border-dark-4 bg-dark-3 px-3 py-1.5 text-tiny-semibold text-light-2 hover:bg-dark-4 disabled:opacity-50"
                        >
                          Decline
                        </button>
                      </>
                    )}
                  </div>
                )}

                {item.type === "community_request" &&
                  item.communityRequestContext && (
                    <div className="relative z-10 flex shrink-0 items-center gap-2 self-end sm:self-center">
                      {resolvedState ? (
                        <span className="rounded-full bg-dark-3 px-3 py-1 text-tiny-medium capitalize text-light-3">
                          {resolvedState}
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleCommunityAction(item, "approve")
                            }
                            className="cursor-pointer rounded-lg bg-primary-500 px-3 py-1.5 text-tiny-semibold text-white hover:bg-primary-500/90 disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleCommunityAction(item, "decline")
                            }
                            className="cursor-pointer rounded-lg border border-dark-4 bg-dark-3 px-3 py-1.5 text-tiny-semibold text-light-2 hover:bg-dark-4 disabled:opacity-50"
                          >
                            Decline
                          </button>
                        </>
                      )}
                    </div>
                  )}
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={isMorePending}
            onClick={handleLoadMore}
            className="cursor-pointer rounded-lg border border-dark-4 bg-dark-2 px-4 py-2 text-small-medium text-light-1 hover:bg-dark-3 disabled:opacity-50"
          >
            {isMorePending ? "Loading..." : "Load more activity"}
          </button>
        </div>
      )}
    </div>
  );
};

export default ActivityFeedClient;
