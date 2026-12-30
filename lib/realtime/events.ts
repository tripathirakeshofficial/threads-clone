/**
 * Transport-agnostic real-time event definitions for Threads Clone.
 *
 * Designed for Vercel Hobby (serverless) deployments: these types describe
 * what changed (messages, read receipts, unsends, activity items) without
 * locking the UI into WebSockets, SSE, or polling.
 */

export type RealtimeDomain = "conversations" | "activity";

export type RealtimeEventType =
  | "message.created"
  | "message.read"
  | "message.unsent"
  | "conversation.updated"
  | "activity.created"
  | "activity.read_sync";

export interface MessageCreatedPayload {
  conversationId: string;
  messageId: string;
  senderId: string;
  createdAt: string;
}

export interface MessageReadPayload {
  conversationId: string;
  readerId: string;
  readAt: string;
}

export interface MessageUnsentPayload {
  conversationId: string;
  messageId: string;
  unsentAt: string;
}

export interface ConversationUpdatedPayload {
  conversationId: string;
  status: "active" | "pending" | "deleted";
  updatedAt: string;
}

export interface ActivityCreatedPayload {
  activityId: string;
  category:
    | "follows"
    | "followRequests"
    | "likes"
    | "replies"
    | "mentions"
    | "communities"
    | "messages";
  createdAt: string;
}

export interface ActivityReadSyncPayload {
  unreadCount: number;
  syncedAt: string;
}

export type RealtimeEvent =
  | {
      type: "message.created";
      domain: "conversations";
      payload: MessageCreatedPayload;
    }
  | {
      type: "message.read";
      domain: "conversations";
      payload: MessageReadPayload;
    }
  | {
      type: "message.unsent";
      domain: "conversations";
      payload: MessageUnsentPayload;
    }
  | {
      type: "conversation.updated";
      domain: "conversations";
      payload: ConversationUpdatedPayload;
    }
  | {
      type: "activity.created";
      domain: "activity";
      payload: ActivityCreatedPayload;
    }
  | {
      type: "activity.read_sync";
      domain: "activity";
      payload: ActivityReadSyncPayload;
    };

export interface SyncSnapshot {
  /** Monotonic cursor or ISO timestamp used to detect new server state. */
  cursor: string;
  /** Unread DM / request badge count if applicable. */
  unreadConversations?: number;
  /** Unread Activity badge count if applicable. */
  unreadActivity?: number;
  /** Optional typed events derived from the latest poll/sync. */
  events?: RealtimeEvent[];
}

/**
 * Helper to build a strongly typed event object while keeping
 * `domain` automatically paired with `type`.
 */
export function createRealtimeEvent<T extends RealtimeEvent>(event: T): T {
  return event;
}

/**
 * Narrows an event to the conversations domain for DM UI consumers.
 */
export function isConversationEvent(
  event: RealtimeEvent,
): event is Extract<RealtimeEvent, { domain: "conversations" }> {
  return event.domain === "conversations";
}

/**
 * Narrows an event to the activity domain for feed and badge consumers.
 */
export function isActivityEvent(
  event: RealtimeEvent,
): event is Extract<RealtimeEvent, { domain: "activity" }> {
  return event.domain === "activity";
}
