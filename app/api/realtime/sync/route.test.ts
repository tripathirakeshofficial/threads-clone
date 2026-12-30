import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  connectToDatabaseMock,
  userFindOneMock,
  conversationFindMock,
  messageUpdateManyMock,
  messageFindOneMock,
  getUnreadActivityCountMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  connectToDatabaseMock: vi.fn(),
  userFindOneMock: vi.fn(),
  conversationFindMock: vi.fn(),
  messageUpdateManyMock: vi.fn(),
  messageFindOneMock: vi.fn(),
  getUnreadActivityCountMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findOne: userFindOneMock,
  },
}));

vi.mock("@/database/models/conversation.model", () => ({
  default: {
    find: conversationFindMock,
  },
}));

vi.mock("@/database/models/message.model", () => ({
  default: {
    updateMany: messageUpdateManyMock,
    findOne: messageFindOneMock,
  },
}));

vi.mock("@/database/actions/activity.actions", () => ({
  getUnreadActivityCount: getUnreadActivityCountMock,
}));

import { GET } from "@/app/api/realtime/sync/route";

function makeRequest(url = "http://localhost/api/realtime/sync") {
  return new NextRequest(url);
}

describe("GET /api/realtime/sync", () => {
  const userId = new Types.ObjectId();
  const convId1 = new Types.ObjectId();
  const convId2 = new Types.ObjectId();
  const msgId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    getUnreadActivityCountMock.mockResolvedValue(0);
    messageUpdateManyMock.mockResolvedValue({ modifiedCount: 0 });
  });

  it("returns 401 when unauthenticated", async () => {
    authMock.mockResolvedValueOnce({ userId: null });

    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("returns 404 when user is missing or deactivated", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce(null),
      }),
    });

    const missingRes = await GET(makeRequest());
    expect(missingRes.status).toBe(404);

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce({ _id: userId, isDeactivated: true }),
      }),
    });

    const deactivatedRes = await GET(makeRequest());
    expect(deactivatedRes.status).toBe(404);
  });

  it("aggregates unread counts from Map and plain objects, clamps pending, and returns snapshot", async () => {
    const t1 = new Date("2026-12-26T10:00:00.000Z");
    const t2 = new Date("2026-12-26T12:00:00.000Z");

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce({ _id: userId, isDeactivated: false }),
      }),
    });

    conversationFindMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce([
          {
            _id: convId1,
            status: "active",
            unreadCounts: new Map([[String(userId), 3]]),
            lastMessageAt: t1,
          },
          {
            _id: convId2,
            status: "pending",
            unreadCounts: { [String(userId)]: 0 },
            updatedAt: t2,
          },
        ]),
      }),
    });
    getUnreadActivityCountMock.mockResolvedValueOnce(7);

    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store, max-age=0");

    const body = await res.json();
    expect(body).toEqual({
      cursor: t2.toISOString(),
      unreadConversations: 4,
      unreadActivity: 7,
      threadMeta: null,
    });
  });

  it("returns 400 for invalid conversationId and 403 when user is not a participant", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce({ _id: userId, isDeactivated: false }),
      }),
    });
    conversationFindMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce([]),
      }),
    });

    const invalidRes = await GET(
      makeRequest("http://localhost/api/realtime/sync?conversationId=not-valid"),
    );
    expect(invalidRes.status).toBe(400);

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce({ _id: userId, isDeactivated: false }),
      }),
    });
    conversationFindMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce([{ _id: convId1, status: "active" }]),
      }),
    });

    const forbiddenRes = await GET(
      makeRequest(
        `http://localhost/api/realtime/sync?conversationId=${String(convId2)}`,
      ),
    );
    expect(forbiddenRes.status).toBe(403);
  });

  it("marks incoming messages delivered and includes threadMeta when conversationId is valid", async () => {
    const convTime = new Date("2026-12-26T10:00:00.000Z");
    const msgTime = new Date("2026-12-26T14:00:00.000Z");

    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce({ _id: userId, isDeactivated: false }),
      }),
    });
    conversationFindMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce([
          {
            _id: convId1,
            status: "active",
            unreadCounts: {},
            lastMessageAt: convTime,
          },
        ]),
      }),
    });
    messageFindOneMock.mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValueOnce({
            _id: msgId,
            createdAt: msgTime,
          }),
        }),
      }),
    });

    const res = await GET(
      makeRequest(
        `http://localhost/api/realtime/sync?conversationId=${String(convId1)}`,
      ),
    );

    expect(res.status).toBe(200);
    expect(messageUpdateManyMock).toHaveBeenCalledWith(
      {
        conversationId: convId1,
        senderId: { $ne: userId },
        deliveredTo: { $ne: userId },
      },
      { $addToSet: { deliveredTo: userId } },
    );

    const body = await res.json();
    expect(body.cursor).toBe(msgTime.toISOString());
    expect(body.threadMeta).toEqual({
      conversationId: String(convId1),
      lastMessageId: String(msgId),
      lastMessageAt: msgTime.toISOString(),
    });
  });

  it("handles thread with no messages and returns 500 on unexpected errors", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce({ _id: userId, isDeactivated: false }),
      }),
    });
    conversationFindMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce([{ _id: convId1, status: "active" }]),
      }),
    });
    messageFindOneMock.mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValueOnce(null),
        }),
      }),
    });

    const emptyThreadRes = await GET(
      makeRequest(
        `http://localhost/api/realtime/sync?conversationId=${String(convId1)}`,
      ),
    );
    expect(emptyThreadRes.status).toBe(200);
    await expect(emptyThreadRes.json()).resolves.toMatchObject({
      threadMeta: {
        conversationId: String(convId1),
        lastMessageId: null,
        lastMessageAt: null,
      },
    });

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    authMock.mockRejectedValueOnce(new Error("Clerk outage"));

    const errRes = await GET(makeRequest());
    expect(errRes.status).toBe(500);
    await expect(errRes.json()).resolves.toEqual({
      error: "Failed to sync realtime state",
    });
    consoleErrorSpy.mockRestore();
  });
});
