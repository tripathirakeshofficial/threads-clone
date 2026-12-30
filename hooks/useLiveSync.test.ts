import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLiveSync } from "@/hooks/useLiveSync";
import type { SyncSnapshot } from "@/lib/realtime/events";

describe("hooks/useLiveSync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("performs initial sync, invokes onSnapshot, and supports manual refresh", async () => {
    const snap1: SyncSnapshot = {
      cursor: "2026-12-30T00:00:00.000Z",
      unreadConversations: 1,
      unreadActivity: 2,
    };
    const snap2: SyncSnapshot = {
      cursor: "2026-12-30T00:01:00.000Z",
      unreadConversations: 0,
      unreadActivity: 3,
    };
    const onSnapshot = vi.fn();
    const fetcher = vi
      .fn<(signal: AbortSignal) => Promise<SyncSnapshot>>()
      .mockResolvedValueOnce(snap1)
      .mockResolvedValueOnce(snap2);

    const { result } = renderHook(() =>
      useLiveSync({
        fetcher,
        intervalMs: 10000,
        onSnapshot,
      }),
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.snapshot).toEqual(snap1);
    expect(result.current.error).toBeNull();
    expect(onSnapshot).toHaveBeenCalledWith(snap1);

    await act(async () => {
      await result.current.refresh();
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current.snapshot).toEqual(snap2);
    expect(onSnapshot).toHaveBeenCalledWith(snap2);
  });

  it("skips polling while disabled and aborts in-flight requests on unmount", async () => {
    const fetcher = vi.fn(
      (signal: AbortSignal) =>
        new Promise<SyncSnapshot>((_resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );

    const { rerender, unmount } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useLiveSync({ fetcher, enabled, intervalMs: 5000 }),
      { initialProps: { enabled: false } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(fetcher).not.toHaveBeenCalled();

    rerender({ enabled: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    const signal = fetcher.mock.calls[0][0];
    expect(signal.aborted).toBe(false);

    unmount();
    expect(signal.aborted).toBe(true);
  });

  it("backs off on Error and non-Error rejections, then resets on recovery", async () => {
    const fetcher = vi
      .fn<(signal: AbortSignal) => Promise<SyncSnapshot>>()
      .mockRejectedValueOnce(new Error("Network down"))
      .mockRejectedValueOnce("raw failure")
      .mockResolvedValueOnce({
        cursor: "2026-12-30T00:02:00.000Z",
        unreadConversations: 0,
        unreadActivity: 0,
      });

    const { result } = renderHook(() =>
      useLiveSync({ fetcher, intervalMs: 1000, maxBackoffMs: 5000 }),
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.error?.message).toBe("Network down");

    // Backoff after 1 failure: 1000 * 2^1 = 2000ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current.error?.message).toBe("Failed to sync live state");

    // Backoff after 2 failures: 1000 * 2^2 = 4000ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(result.current.error).toBeNull();
    expect(result.current.snapshot?.cursor).toBe("2026-12-30T00:02:00.000Z");
  });

  it("skips scheduled sync while hidden and catches up on visibilitychange / focus", async () => {
    const fetcher = vi
      .fn<(signal: AbortSignal) => Promise<SyncSnapshot>>()
      .mockResolvedValue({
        cursor: "2026-12-30T00:03:00.000Z",
        unreadConversations: 0,
        unreadActivity: 0,
      });

    renderHook(() => useLiveSync({ fetcher, intervalMs: 2000 }));

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Focus while hidden does not sync
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await Promise.resolve();
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Return to visible triggers immediate catch-up
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
