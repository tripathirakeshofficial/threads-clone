"use client";

import type { SyncSnapshot } from "@/lib/realtime/events";

export interface ThreadSyncMeta {
  conversationId: string;
  lastMessageId: string | null;
  lastMessageAt: string | null;
}

export interface RealtimeSyncResponse extends SyncSnapshot {
  threadMeta?: ThreadSyncMeta | null;
}

/**
 * Fetches a lightweight real-time snapshot from `/api/realtime/sync`.
 *
 * - Pass `conversationId` when inside an active chat so the server also
 *   returns the latest message ID/timestamp for change detection.
 * - Honors `AbortSignal` so `useLiveSync` can cancel stale requests cleanly.
 */
export async function fetchRealtimeSync(
  signal?: AbortSignal,
  conversationId?: string,
): Promise<RealtimeSyncResponse> {
  const params = new URLSearchParams();
  if (conversationId) {
    params.set("conversationId", conversationId);
  }

  const query = params.toString();
  const url = query ? `/api/realtime/sync?${query}` : "/api/realtime/sync";

  const response = await fetch(url, {
    method: "GET",
    signal,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Realtime sync failed with status ${response.status}`);
  }

  return (await response.json()) as RealtimeSyncResponse;
}
