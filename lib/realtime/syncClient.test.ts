import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchRealtimeSync } from "@/lib/realtime/syncClient";

describe("lib/realtime/syncClient", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches /api/realtime/sync without query params and forwards signal", async () => {
    const controller = new AbortController();
    const payload = {
      cursor: "2026-12-30T00:00:00.000Z",
      unreadConversations: 2,
      unreadActivity: 5,
      threadMeta: null,
    };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValueOnce(payload),
    });

    const result = await fetchRealtimeSync(controller.signal);

    expect(fetchMock).toHaveBeenCalledWith("/api/realtime/sync", {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
    });
    expect(result).toEqual(payload);
  });

  it("appends conversationId query param when provided", async () => {
    const payload = {
      cursor: "2026-12-30T01:00:00.000Z",
      unreadConversations: 0,
      unreadActivity: 1,
      threadMeta: {
        conversationId: "conv_123",
        lastMessageId: "msg_9",
        lastMessageAt: "2026-12-30T01:00:00.000Z",
      },
    };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValueOnce(payload),
    });

    const result = await fetchRealtimeSync(undefined, "conv_123");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/realtime/sync?conversationId=conv_123",
      expect.objectContaining({ method: "GET" }),
    );
    expect(result).toEqual(payload);
  });

  it("throws an error with the HTTP status when response is not ok", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: vi.fn(),
    });

    await expect(fetchRealtimeSync()).rejects.toThrow(
      "Realtime sync failed with status 503",
    );
  });
});
