"use client";

import { Loader2, Lock, MessageSquarePlus, Trash2, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { ConversationCursor } from "@/database/actions/message.actions";
import { useLiveSync } from "@/hooks/useLiveSync";
import {
  deleteConversationAction,
  fetchMoreConversationsAction,
  startDirectConversationAction,
} from "@/lib/actions/message.actions";
import { fetchRealtimeSync } from "@/lib/realtime/syncClient";
import { formatRelativeTime } from "@/lib/utils";

export interface ConversationSummary {
  id: string;
  isGroup?: boolean;
  groupTitle?: string | null;
  memberCount?: number;
  status: "active" | "pending" | "declined";
  initiatedBy: string;
  isRequestFromOther: boolean;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastMessageSenderId: string | null;
  unreadCount: number;
  otherUser: {
    id: string;
    name: string;
    username: string;
    image: string;
    isPrivate: boolean;
  } | null;
}

interface FollowingUserOption {
  id: string;
  name: string;
  username: string;
  image: string;
  isPrivate: boolean;
}

interface ConversationListProps {
  inboxConversations: ConversationSummary[];
  requestConversations: ConversationSummary[];
  activeConversationId?: string;
  initialInboxCursor?: ConversationCursor | null;
  initialInboxHasMore?: boolean;
  initialRequestsCursor?: ConversationCursor | null;
  initialRequestsHasMore?: boolean;
  onStartConversation?: (
    recipientId: string,
  ) => Promise<{ success: boolean; conversationId?: string; message?: string }>;
}

const ConversationList = ({
  inboxConversations,
  requestConversations,
  activeConversationId,
  initialInboxCursor = null,
  initialInboxHasMore = false,
  initialRequestsCursor = null,
  initialRequestsHasMore = false,
  onStartConversation,
}: ConversationListProps) => {
  const router = useRouter();
  const initialTab = useMemo(() => {
    if (
      activeConversationId &&
      requestConversations.some((c) => c.id === activeConversationId)
    ) {
      return "requests" as const;
    }
    return "inbox" as const;
  }, [activeConversationId, requestConversations]);

  const [tab, setTab] = useState<"inbox" | "requests">(initialTab);
  const [query, setQuery] = useState("");

  const [inboxItems, setInboxItems] =
    useState<ConversationSummary[]>(inboxConversations);
  const [inboxCursor, setInboxCursor] = useState<ConversationCursor | null>(
    initialInboxCursor,
  );
  const [inboxHasMore, setInboxHasMore] = useState(initialInboxHasMore);

  const [requestItems, setRequestItems] =
    useState<ConversationSummary[]>(requestConversations);
  const [requestsCursor, setRequestsCursor] =
    useState<ConversationCursor | null>(initialRequestsCursor);
  const [requestsHasMore, setRequestsHasMore] = useState(
    initialRequestsHasMore,
  );

  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [isFollowingOpen, setIsFollowingOpen] = useState(false);
  const [followingUsers, setFollowingUsers] = useState<FollowingUserOption[]>(
    [],
  );
  const [isLoadingFollowing, setIsLoadingFollowing] = useState(false);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);

  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const lastCursorRef = useRef<string | null>(null);

  useEffect(() => {
    setInboxItems(inboxConversations);
    setInboxCursor(initialInboxCursor);
    setInboxHasMore(initialInboxHasMore);
  }, [inboxConversations, initialInboxCursor, initialInboxHasMore]);

  useEffect(() => {
    setRequestItems(requestConversations);
    setRequestsCursor(initialRequestsCursor);
    setRequestsHasMore(initialRequestsHasMore);
  }, [requestConversations, initialRequestsCursor, initialRequestsHasMore]);

  useEffect(() => {
    if (!isFollowingOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsFollowingOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isFollowingOpen]);

  const handleToggleFollowingDropdown = async () => {
    const nextOpen = !isFollowingOpen;
    setIsFollowingOpen(nextOpen);

    if (!nextOpen) return;
    setIsLoadingFollowing(true);
    try {
      const res = await fetch("/api/users/following", { cache: "no-store" });
      if (!res.ok) {
        toast.error("Unable to load following accounts.");
        return;
      }
      const data = (await res.json()) as { users?: FollowingUserOption[] };
      setFollowingUsers(data.users ?? []);
    } finally {
      setIsLoadingFollowing(false);
    }
  };

  const handlePickFollowingUser = async (user: FollowingUserOption) => {
    if (startingUserId) return;

    const existing = [...inboxItems, ...requestItems].find((c) =>
      !c.isGroup && c.otherUser ? c.otherUser.id === user.id : false,
    );
    if (existing) {
      setIsFollowingOpen(false);
      router.push(`/conversations/${existing.id}`);
      return;
    }

    const startConversation =
      onStartConversation ?? startDirectConversationAction;

    setStartingUserId(user.id);
    try {
      const result = await startConversation(user.id);
      if (!result.success || !result.conversationId) {
        toast.error(result.message || "Unable to start conversation.");
        return;
      }
      setIsFollowingOpen(false);
      router.push(`/conversations/${result.conversationId}`);
      router.refresh();
    } finally {
      setStartingUserId(null);
    }
  };

  const syncFetcher = useCallback(
    (signal: AbortSignal) => fetchRealtimeSync(signal, activeConversationId),
    [activeConversationId],
  );

  const handleSyncSnapshot = useCallback(
    (snapshot: { cursor?: string }) => {
      if (!snapshot.cursor || deletingId) return;
      if (lastCursorRef.current === null) {
        lastCursorRef.current = snapshot.cursor;
        return;
      }
      if (snapshot.cursor !== lastCursorRef.current) {
        lastCursorRef.current = snapshot.cursor;
        router.refresh();
      }
    },
    [deletingId, router],
  );

  useLiveSync({
    fetcher: syncFetcher,
    intervalMs: 12000,
    onSnapshot: handleSyncSnapshot,
  });

  const sourceList = tab === "inbox" ? inboxItems : requestItems;
  const currentCursor = tab === "inbox" ? inboxCursor : requestsCursor;
  const hasMore = tab === "inbox" ? inboxHasMore : requestsHasMore;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sourceList;
    return sourceList.filter((item) => {
      const title = item.groupTitle?.toLowerCase() ?? "";
      const name = item.otherUser?.name.toLowerCase() ?? "";
      const username = item.otherUser?.username.toLowerCase() ?? "";
      const preview = item.lastMessagePreview.toLowerCase();
      return (
        title.includes(q) ||
        name.includes(q) ||
        username.includes(q) ||
        preview.includes(q)
      );
    });
  }, [query, sourceList]);

  const handleLoadMore = useCallback(async () => {
    if (!hasMore || !currentCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const result = await fetchMoreConversationsAction(tab, currentCursor, 20);
      if (!result.success) {
        if (tab === "inbox") setInboxHasMore(false);
        else setRequestsHasMore(false);
        return;
      }

      if (tab === "inbox") {
        setInboxItems((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const unique = result.conversations.filter(
            (c) => !existingIds.has(c.id),
          );
          return [...prev, ...unique];
        });
        setInboxCursor(result.nextCursor);
        setInboxHasMore(result.hasMore);
      } else {
        setRequestItems((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const unique = result.conversations.filter(
            (c) => !existingIds.has(c.id),
          );
          return [...prev, ...unique];
        });
        setRequestsCursor(result.nextCursor);
        setRequestsHasMore(result.hasMore);
      }
    } finally {
      setIsLoadingMore(false);
    }
  }, [currentCursor, hasMore, isLoadingMore, tab]);

  useEffect(() => {
    const root = listContainerRef.current;
    const target = sentinelRef.current;
    if (!root || !target || !hasMore || query.trim().length > 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void handleLoadMore();
        }
      },
      { root, rootMargin: "120px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [handleLoadMore, hasMore, query, filtered.length]);

  const handleDeleteConversation = async (conversationId: string) => {
    if (deletingId) return;
    setDeletingId(conversationId);

    const prevInbox = inboxItems;
    const prevRequests = requestItems;

    setInboxItems((prev) => prev.filter((c) => c.id !== conversationId));
    setRequestItems((prev) => prev.filter((c) => c.id !== conversationId));
    setConfirmDeleteId(null);

    const result = await deleteConversationAction(conversationId);
    setDeletingId(null);

    if (!result.success) {
      setInboxItems(prevInbox);
      setRequestItems(prevRequests);
      toast.error(result.message || "Unable to delete conversation.");
      return;
    }

    toast.success("Conversation deleted.");
    if (activeConversationId === conversationId) {
      router.push("/conversations");
    }
    router.refresh();
  };

  return (
    <aside className="flex h-full w-full min-w-0 flex-col border-dark-4 bg-dark-2 xl:border-r">
      <div className="border-b border-dark-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="heading3-bold text-light-1">Conversations</h1>
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => void handleToggleFollowingDropdown()}
              aria-expanded={isFollowingOpen}
              aria-label="Message people you follow"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-dark-4 bg-dark-3 text-light-1 transition-colors hover:bg-dark-4"
            >
              <MessageSquarePlus className="size-4" aria-hidden="true" />
            </button>

            {isFollowingOpen && (
              <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-dark-4 bg-dark-2 p-1.5 shadow-xl">
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-gray-500">
                  Following
                </div>

                {isLoadingFollowing ? (
                  <div className="flex items-center gap-2 px-2.5 py-3 text-small-regular text-light-3">
                    <Loader2 className="size-4 animate-spin" />
                    Loading...
                  </div>
                ) : followingUsers.length === 0 ? (
                  <div className="px-2.5 py-3 text-small-regular text-gray-500">
                    Not following anyone yet.
                  </div>
                ) : (
                  <div className="custom-scrollbar max-h-64 space-y-0.5 overflow-y-auto">
                    {followingUsers.map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        disabled={startingUserId === user.id}
                        onClick={() => void handlePickFollowingUser(user)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-dark-3 disabled:opacity-60"
                      >
                        <Image
                          src={user.image || "/assets/profile.svg"}
                          alt={user.name}
                          width={34}
                          height={34}
                          className="size-8 shrink-0 rounded-full object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-small-semibold leading-tight text-light-1">
                            {user.name}
                          </p>
                          <p className="truncate text-subtle-medium leading-tight text-gray-500">
                            @{user.username}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setTab("inbox")}
            className={`flex-1 rounded-lg px-3 py-1.5 text-small-medium transition-colors ${
              tab === "inbox"
                ? "bg-primary-500 text-white"
                : "bg-dark-3 text-light-2 hover:bg-dark-4"
            }`}
          >
            Inbox
          </button>
          <button
            type="button"
            onClick={() => setTab("requests")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-small-medium transition-colors ${
              tab === "requests"
                ? "bg-primary-500 text-white"
                : "bg-dark-3 text-light-2 hover:bg-dark-4"
            }`}
          >
            <span>Requests</span>
            {requestItems.length > 0 && (
              <span
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold leading-none tabular-nums ${
                  tab === "requests"
                    ? "bg-white text-primary-500"
                    : "bg-primary-500 text-white"
                }`}
              >
                {requestItems.length > 99 ? "99+" : requestItems.length}
              </span>
            )}
          </button>
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversations..."
          className="mt-3 w-full rounded-lg border border-dark-4 bg-dark-1 px-3 py-2 text-small-regular text-light-1 placeholder:text-gray-500 focus:border-primary-500 focus:outline-none"
        />
      </div>

      <div
        ref={listContainerRef}
        className="custom-scrollbar flex-1 divide-y divide-dark-4/60 overflow-y-auto"
      >
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center text-small-regular text-gray-500">
            {tab === "requests"
              ? "No pending message requests."
              : "No conversations yet. Visit someone's profile to start a chat."}
          </div>
        ) : (
          <>
            {filtered.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isConfirming = confirmDeleteId === conv.id;
              const isDeleting = deletingId === conv.id;
              const other = conv.otherUser;
              const avatar = other?.image || "/assets/profile.svg";
              const isGroupChat = Boolean(conv.isGroup);
              const displayTitle = isGroupChat
                ? conv.groupTitle?.trim() || "Group chat"
                : (other?.name ?? "Unknown User");
              const memberCount = conv.memberCount ?? 2;

              return (
                <div
                  key={conv.id}
                  className={`group relative flex items-center gap-3 px-4 py-3.5 transition-colors ${
                    isActive ? "bg-dark-3" : "hover:bg-dark-3/60"
                  }`}
                >
                  <Link
                    href={`/conversations/${conv.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <div className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-dark-3">
                      {isGroupChat ? (
                        <Users
                          className="size-5 text-light-1"
                          aria-hidden="true"
                        />
                      ) : (
                        <Image
                          src={avatar}
                          alt={other ? `${other.name}'s avatar` : "User avatar"}
                          width={44}
                          height={44}
                          className="size-11 rounded-full object-cover"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-small-semibold text-light-1">
                            {displayTitle}
                          </span>
                          {isGroupChat ? (
                            <span className="shrink-0 rounded-full bg-dark-1 px-1.5 py-0.5 text-[10px] font-medium text-light-3 tabular-nums">
                              {memberCount}
                            </span>
                          ) : (
                            other?.isPrivate && (
                              <Lock
                                className="size-3 shrink-0 text-light-3"
                                aria-label="Private account"
                              />
                            )
                          )}
                        </div>
                        {conv.lastMessageAt && (
                          <span className="shrink-0 text-subtle-medium text-gray-500">
                            {formatRelativeTime(conv.lastMessageAt)}
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="truncate text-small-regular text-light-3">
                          {isGroupChat
                            ? `${memberCount} members · ${conv.lastMessagePreview || "No messages yet"}`
                            : conv.status === "pending" &&
                                !conv.isRequestFromOther
                              ? `Request sent · ${conv.lastMessagePreview || "Pending"}`
                              : conv.lastMessagePreview || "No messages yet"}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary-500 px-1.5 text-[11px] font-semibold leading-none text-white tabular-nums">
                            {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>

                  {isConfirming ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="rounded-md bg-red-500/90 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                      >
                        {isDeleting ? "..." : "Delete"}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md border border-dark-4 bg-dark-1 px-2 py-1 text-[11px] text-light-2 hover:bg-dark-4 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteId(conv.id)}
                      aria-label="Delete conversation"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-500 opacity-70 transition-opacity hover:bg-dark-1 hover:text-red-400 group-hover:opacity-100"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}

            {hasMore && query.trim().length === 0 && (
              <div
                ref={sentinelRef}
                className="flex items-center justify-center py-4 text-subtle-medium text-gray-500"
              >
                {isLoadingMore ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    Loading more conversations...
                  </span>
                ) : (
                  <span>Scroll for more</span>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

export default ConversationList;
