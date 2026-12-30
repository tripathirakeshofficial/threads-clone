import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useLiveSyncMock, fetchRealtimeSyncMock } = vi.hoisted(() => ({
  useLiveSyncMock: vi.fn(),
  fetchRealtimeSyncMock: vi.fn(),
}));

vi.mock("@/hooks/useLiveSync", () => ({
  useLiveSync: (options: unknown) => useLiveSyncMock(options),
}));

vi.mock("@/lib/realtime/syncClient", () => ({
  fetchRealtimeSync: (signal?: AbortSignal, conversationId?: string) =>
    fetchRealtimeSyncMock(signal, conversationId),
}));

import { useRealtimeCounts } from "@/hooks/useRealtimeCounts";

describe("hooks/useRealtimeCounts", () => {
  const refreshMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    useLiveSyncMock.mockImplementation(() => ({
      isSyncing: false,
      refresh: refreshMock,
    }));
  });

  it("initializes counts, wires useLiveSync options, and delegates fetcher/refresh", async () => {
    const controller = new AbortController();
    fetchRealtimeSyncMock.mockResolvedValueOnce({ cursor: "now" });

    const { result } = renderHook(() =>
      useRealtimeCounts({
        initialUnreadActivity: 4,
        initialUnreadConversations: 2,
        enabled: true,
        intervalMs: 15000,
      }),
    );

    expect(result.current.unreadActivity).toBe(4);
    expect(result.current.unreadConversations).toBe(2);
    expect(result.current.isSyncing).toBe(false);

    const lastOptions = useLiveSyncMock.mock.calls.at(-1)?.[0] as {
      fetcher: (signal: AbortSignal) => Promise<unknown>;
      enabled: boolean;
      intervalMs: number;
      onSnapshot: (snapshot: {
        unreadActivity?: number;
        unreadConversations?: number;
      }) => void;
    };

    expect(lastOptions.enabled).toBe(true);
    expect(lastOptions.intervalMs).toBe(15000);

    await lastOptions.fetcher(controller.signal);
    expect(fetchRealtimeSyncMock).toHaveBeenCalledWith(
      controller.signal,
      undefined,
    );

    await act(async () => {
      await result.current.refresh();
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("updates counts from snapshots and supports optimistic setters", () => {
    const { result } = renderHook(() =>
      useRealtimeCounts({ initialUnreadActivity: 1 }),
    );

    const lastOptions = useLiveSyncMock.mock.calls.at(-1)?.[0] as {
      onSnapshot: (snapshot: {
        unreadActivity?: number;
        unreadConversations?: number;
      }) => void;
    };

    act(() => {
      lastOptions.onSnapshot({
        unreadActivity: 9,
        unreadConversations: 3,
      });
    });
    expect(result.current.unreadActivity).toBe(9);
    expect(result.current.unreadConversations).toBe(3);

    act(() => {
      lastOptions.onSnapshot({});
    });
    expect(result.current.unreadActivity).toBe(9);
    expect(result.current.unreadConversations).toBe(3);

    act(() => {
      result.current.setUnreadActivity((prev) => prev + 2);
      result.current.setUnreadConversations(0);
    });
    expect(result.current.unreadActivity).toBe(11);
    expect(result.current.unreadConversations).toBe(0);
  });
});
