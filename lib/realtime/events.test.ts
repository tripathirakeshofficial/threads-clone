import { describe, expect, it } from "vitest";
import {
  createRealtimeEvent,
  isActivityEvent,
  isConversationEvent,
  type RealtimeEvent,
} from "@/lib/realtime/events";

describe("lib/realtime/events", () => {
  it("creates typed conversation events and narrows them properly", () => {
    const event: RealtimeEvent = createRealtimeEvent({
      type: "message.created",
      domain: "conversations",
      payload: {
        conversationId: "conv_1",
        messageId: "msg_1",
        senderId: "user_1",
        createdAt: "2026-12-29T00:00:00.000Z",
      },
    });

    expect(isConversationEvent(event)).toBe(true);
    expect(isActivityEvent(event)).toBe(false);
  });

  it("creates typed activity events and narrows them properly", () => {
    const event: RealtimeEvent = createRealtimeEvent({
      type: "activity.read_sync",
      domain: "activity",
      payload: {
        unreadCount: 0,
        syncedAt: "2026-12-29T00:00:00.000Z",
      },
    });

    expect(isActivityEvent(event)).toBe(true);
    expect(isConversationEvent(event)).toBe(false);
  });
});
