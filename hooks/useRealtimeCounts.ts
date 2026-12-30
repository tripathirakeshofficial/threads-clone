"use client";

import { useCallback, useState } from "react";
import { useLiveSync } from "@/hooks/useLiveSync";
import { fetchRealtimeSync } from "@/lib/realtime/syncClient";

export interface UseRealtimeCountsOptions {
  initialUnreadActivity: number;
  initialUnreadConversations?: number;
  enabled?: boolean;
  /** Default 30s for global nav badges so Vercel Hobby stays light. */
  intervalMs?: number;
}

export interface UseRealtimeCountsResult {
  unreadActivity: number;
  unreadConversations: number;
  isSyncing: boolean;
  /** Allows manual refresh (e.g., after marking activity read or leaving /conversations). */
  refresh: () => Promise<void>;
  /** Allows optimistic badge updates from local actions. */
  setUnreadActivity: (value: number | ((prev: number) => number)) => void;
  setUnreadConversations: (value: number | ((prev: number) => number)) => void;
}

/**
 * Shared badge sync hook for navigation shells (`LeftSidebar`, `Bottombar`).
 *
 * Uses a slightly longer polling interval (30s default) than an open chat
 * thread to keep Vercel Hobby serverless usage low while still catching up
 * immediately when the user switches tabs or focuses the window.
 */
export function useRealtimeCounts({
  initialUnreadActivity,
  initialUnreadConversations = 0,
  enabled = true,
  intervalMs = 30000,
}: UseRealtimeCountsOptions): UseRealtimeCountsResult {
  const [unreadActivity, setUnreadActivity] = useState(initialUnreadActivity);
  const [unreadConversations, setUnreadConversations] = useState(
    initialUnreadConversations,
  );

  const fetcher = useCallback(
    (signal: AbortSignal) => fetchRealtimeSync(signal),
    [],
  );

  const handleSnapshot = useCallback(
    (snapshot: { unreadActivity?: number; unreadConversations?: number }) => {
      if (typeof snapshot.unreadActivity === "number") {
        setUnreadActivity(snapshot.unreadActivity);
      }
      if (typeof snapshot.unreadConversations === "number") {
        setUnreadConversations(snapshot.unreadConversations);
      }
    },
    [],
  );

  const { isSyncing, refresh } = useLiveSync({
    fetcher,
    enabled,
    intervalMs,
    onSnapshot: handleSnapshot,
  });

  return {
    unreadActivity,
    unreadConversations,
    isSyncing,
    refresh,
    setUnreadActivity,
    setUnreadConversations,
  };
}
