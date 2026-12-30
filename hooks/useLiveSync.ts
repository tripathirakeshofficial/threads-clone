"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SyncSnapshot } from "@/lib/realtime/events";

export interface UseLiveSyncOptions {
  /** Async fetcher that returns the latest server snapshot (cursor + badge counts). */
  fetcher: (signal: AbortSignal) => Promise<SyncSnapshot>;
  /** Normal polling interval in milliseconds while tab is visible (default: 15000). */
  intervalMs?: number;
  /** Maximum backoff interval in milliseconds after repeated failures (default: 60000). */
  maxBackoffMs?: number;
  /** Whether syncing is active (default: true). */
  enabled?: boolean;
  /** Optional callback triggered whenever a snapshot arrives. */
  onSnapshot?: (snapshot: SyncSnapshot) => void;
}

export interface UseLiveSyncResult {
  snapshot: SyncSnapshot | null;
  isSyncing: boolean;
  error: Error | null;
  /** Triggers an immediate sync (e.g., right after sending a message or marking read). */
  refresh: () => Promise<void>;
}

/**
 * Serverless-friendly live sync hook for Vercel Hobby.
 *
 * - Polls only while the browser tab is visible (pauses when hidden).
 * - Immediately catches up when the user returns to the tab (`visibilitychange` / `focus`).
 * - Backs off exponentially on errors and resets once a sync succeeds.
 * - Cancels in-flight requests on unmount or overlapping refreshes.
 */
export function useLiveSync({
  fetcher,
  intervalMs = 15000,
  maxBackoffMs = 60000,
  enabled = true,
  onSnapshot,
}: UseLiveSyncOptions): UseLiveSyncResult {
  const [snapshot, setSnapshot] = useState<SyncSnapshot | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Keep latest callbacks in refs so timers/listeners do not churn unnecessarily.
  const fetcherRef = useRef(fetcher);
  const onSnapshotRef = useRef(onSnapshot);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failuresRef = useRef(0);
  const mountedRef = useRef(true);

  fetcherRef.current = fetcher;
  onSnapshotRef.current = onSnapshot;

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const runSync = useCallback(async () => {
    if (!enabled) return;

    // Cancel any previous in-flight request before starting a fresh one.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (mountedRef.current) {
      setIsSyncing(true);
    }

    try {
      const nextSnapshot = await fetcherRef.current(controller.signal);
      if (controller.signal.aborted || !mountedRef.current) return;

      failuresRef.current = 0;
      setError(null);
      setSnapshot(nextSnapshot);
      onSnapshotRef.current?.(nextSnapshot);
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;

      failuresRef.current += 1;
      const normalized =
        err instanceof Error ? err : new Error("Failed to sync live state");
      setError(normalized);
    } finally {
      if (mountedRef.current && abortRef.current === controller) {
        setIsSyncing(false);
      }
    }
  }, [enabled]);

  useEffect(() => {
    mountedRef.current = true;

    if (!enabled) {
      clearScheduledTimer();
      abortRef.current?.abort();
      return () => {
        mountedRef.current = false;
      };
    }

    const scheduleNext = () => {
      clearScheduledTimer();

      const delay =
        failuresRef.current === 0
          ? intervalMs
          : Math.min(
              intervalMs * 2 ** Math.min(failuresRef.current, 4),
              maxBackoffMs,
            );

      timerRef.current = setTimeout(async () => {
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "hidden"
        ) {
          scheduleNext();
          return;
        }

        await runSync();
        if (mountedRef.current && enabled) {
          scheduleNext();
        }
      }, delay);
    };

    // Initial sync on mount / enable, then schedule recurring checks.
    void runSync().finally(() => {
      if (mountedRef.current && enabled) {
        scheduleNext();
      }
    });

    const handleVisibilityOrFocus = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void runSync().finally(() => {
          if (mountedRef.current && enabled) {
            scheduleNext();
          }
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      mountedRef.current = false;
      clearScheduledTimer();
      abortRef.current?.abort();
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [clearScheduledTimer, enabled, intervalMs, maxBackoffMs, runSync]);

  const refresh = useCallback(async () => {
    clearScheduledTimer();
    await runSync();
  }, [clearScheduledTimer, runSync]);

  return {
    snapshot,
    isSyncing,
    error,
    refresh,
  };
}
