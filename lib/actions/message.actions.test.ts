import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  revalidatePathMock,
  getUserByClerkIdMock,
  getOrCreateDirectConversationMock,
  createMessageInConversationMock,
  getPaginatedConversationsForUserMock,
  getPaginatedMessagesMock,
  markConversationAsReadMock,
  updateMessageRequestStatusMock,
  softDeleteMessageMock,
  deleteConversationForUserMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getOrCreateDirectConversationMock: vi.fn(),
  createMessageInConversationMock: vi.fn(),
  getPaginatedConversationsForUserMock: vi.fn(),
  getPaginatedMessagesMock: vi.fn(),
  markConversationAsReadMock: vi.fn(),
  updateMessageRequestStatusMock: vi.fn(),
  softDeleteMessageMock: vi.fn(),
  deleteConversationForUserMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ currentUser: currentUserMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));
vi.mock("@/database/actions/message.actions", () => ({
  getOrCreateDirectConversation: getOrCreateDirectConversationMock,
  createMessageInConversation: createMessageInConversationMock,
  getPaginatedConversationsForUser: getPaginatedConversationsForUserMock,
  getPaginatedMessages: getPaginatedMessagesMock,
  markConversationAsRead: markConversationAsReadMock,
  updateMessageRequestStatus: updateMessageRequestStatusMock,
  softDeleteMessage: softDeleteMessageMock,
  deleteConversationForUser: deleteConversationForUserMock,
}));

import {
  deleteConversationAction,
  fetchMoreConversationsAction,
  fetchMoreMessagesAction,
  markConversationReadAction,
  respondToMessageRequestAction,
  sendMessageAction,
  startDirectConversationAction,
  unsendMessageAction,
} from "@/lib/actions/message.actions";

describe("lib/actions/message.actions", () => {
  const userId = new Types.ObjectId();
  const targetId = new Types.ObjectId();
  const convId = new Types.ObjectId();
  const msgId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles unauthenticated users across actions", async () => {
    currentUserMock.mockResolvedValue(null);

    expect(await startDirectConversationAction(String(targetId))).toEqual({
      success: false,
      message: "Please sign in to send messages.",
    });
    expect(await sendMessageAction(String(convId), "Hi")).toEqual({
      success: false,
      message: "Please sign in to send messages.",
    });
    expect(
      await fetchMoreConversationsAction("inbox", {
        lastMessageAt: "2026-12-26T00:00:00.000Z",
        id: "c1",
      }),
    ).toEqual({
      success: false,
      conversations: [],
      nextCursor: null,
      hasMore: false,
    });
    expect(
      await fetchMoreMessagesAction(String(convId), {
        createdAt: "2026-12-26T00:00:00.000Z",
        id: "m1",
      }),
    ).toEqual({
      success: false,
      messages: [],
      nextCursor: null,
      hasMore: false,
    });
    expect(await markConversationReadAction(String(convId))).toEqual({
      success: false,
    });
    expect(
      await respondToMessageRequestAction(String(convId), "accept"),
    ).toEqual({
      success: false,
      message: "Please sign in.",
    });
    expect(await unsendMessageAction(String(msgId), String(convId))).toEqual({
      success: false,
      message: "Please sign in.",
    });
    expect(await deleteConversationAction(String(convId))).toEqual({
      success: false,
      message: "Please sign in.",
    });
  });

  it("executes authenticated actions and propagates error messages", async () => {
    currentUserMock.mockResolvedValue({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValue({ _id: userId });

    getOrCreateDirectConversationMock.mockResolvedValueOnce({ _id: convId });
    expect(await startDirectConversationAction(String(targetId))).toEqual({
      success: true,
      conversationId: String(convId),
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/conversations");

    getOrCreateDirectConversationMock.mockResolvedValueOnce(null);
    expect(await startDirectConversationAction(String(targetId))).toEqual({
      success: false,
      message: "Unable to open conversation.",
    });

    getOrCreateDirectConversationMock.mockRejectedValueOnce(
      new Error("Self DM"),
    );
    expect(await startDirectConversationAction(String(userId))).toEqual({
      success: false,
      message: "Self DM",
    });

    getOrCreateDirectConversationMock.mockRejectedValueOnce("non-error");
    expect(await startDirectConversationAction(String(userId))).toEqual({
      success: false,
      message: "Unable to start conversation.",
    });

    const msg = { id: String(msgId), text: "Hello" };
    createMessageInConversationMock.mockResolvedValueOnce(msg);
    expect(await sendMessageAction(String(convId), "Hello")).toEqual({
      success: true,
      message: msg,
    });
    expect(revalidatePathMock).toHaveBeenCalledWith(
      `/conversations/${String(convId)}`,
    );

    createMessageInConversationMock.mockRejectedValueOnce(
      new Error("Declined"),
    );
    expect(await sendMessageAction(String(convId), "Hello")).toEqual({
      success: false,
      message: "Declined",
    });

    createMessageInConversationMock.mockRejectedValueOnce("boom");
    expect(await sendMessageAction(String(convId), "Hello")).toEqual({
      success: false,
      message: "Failed to send message.",
    });

    getPaginatedConversationsForUserMock.mockResolvedValueOnce({
      conversations: [],
      nextCursor: null,
      hasMore: false,
    });
    expect(
      await fetchMoreConversationsAction("requests", {
        lastMessageAt: "2026-12-26T00:00:00.000Z",
        id: "c1",
      }),
    ).toEqual({
      success: true,
      conversations: [],
      nextCursor: null,
      hasMore: false,
    });

    getPaginatedConversationsForUserMock.mockRejectedValueOnce(
      new Error("db down"),
    );
    expect(
      await fetchMoreConversationsAction("inbox", {
        lastMessageAt: "2026-12-26T00:00:00.000Z",
        id: "c1",
      }),
    ).toEqual({
      success: false,
      conversations: [],
      nextCursor: null,
      hasMore: false,
    });

    getPaginatedMessagesMock.mockResolvedValueOnce({
      messages: [msg],
      nextCursor: null,
      hasMore: false,
    });
    expect(
      await fetchMoreMessagesAction(String(convId), {
        createdAt: "2026-12-26T00:00:00.000Z",
        id: "m1",
      }),
    ).toEqual({
      success: true,
      messages: [msg],
      nextCursor: null,
      hasMore: false,
    });

    getPaginatedMessagesMock.mockRejectedValueOnce(new Error("forbidden"));
    expect(
      await fetchMoreMessagesAction(String(convId), {
        createdAt: "2026-12-26T00:00:00.000Z",
        id: "m1",
      }),
    ).toEqual({
      success: false,
      messages: [],
      nextCursor: null,
      hasMore: false,
    });

    expect(await markConversationReadAction(String(convId))).toEqual({
      success: true,
    });

    markConversationAsReadMock.mockRejectedValueOnce(new Error("fail"));
    expect(await markConversationReadAction(String(convId))).toEqual({
      success: false,
    });

    updateMessageRequestStatusMock.mockResolvedValueOnce({
      id: String(convId),
      status: "active",
    });
    expect(
      await respondToMessageRequestAction(String(convId), "accept"),
    ).toEqual({
      success: true,
      id: String(convId),
      status: "active",
    });

    updateMessageRequestStatusMock.mockRejectedValueOnce(
      new Error("Not recipient"),
    );
    expect(
      await respondToMessageRequestAction(String(convId), "decline"),
    ).toEqual({
      success: false,
      message: "Not recipient",
    });

    updateMessageRequestStatusMock.mockRejectedValueOnce(null);
    expect(
      await respondToMessageRequestAction(String(convId), "decline"),
    ).toEqual({
      success: false,
      message: "Unable to update request.",
    });

    softDeleteMessageMock.mockResolvedValueOnce({
      id: String(msgId),
      isDeleted: true,
    });
    expect(await unsendMessageAction(String(msgId), String(convId))).toEqual({
      success: true,
      id: String(msgId),
      isDeleted: true,
    });

    softDeleteMessageMock.mockRejectedValueOnce(new Error("Missing msg"));
    expect(await unsendMessageAction(String(msgId), String(convId))).toEqual({
      success: false,
      message: "Missing msg",
    });

    softDeleteMessageMock.mockRejectedValueOnce(42);
    expect(await unsendMessageAction(String(msgId), String(convId))).toEqual({
      success: false,
      message: "Unable to unsend message.",
    });

    deleteConversationForUserMock.mockResolvedValueOnce({
      id: String(convId),
      deleted: true,
    });
    expect(await deleteConversationAction(String(convId))).toEqual({
      success: true,
      id: String(convId),
      deleted: true,
    });

    deleteConversationForUserMock.mockRejectedValueOnce(new Error("Invalid"));
    expect(await deleteConversationAction(String(convId))).toEqual({
      success: false,
      message: "Invalid",
    });

    deleteConversationForUserMock.mockRejectedValueOnce({});
    expect(await deleteConversationAction(String(convId))).toEqual({
      success: false,
      message: "Unable to delete conversation.",
    });
  });
});
