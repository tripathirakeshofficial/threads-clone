import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  getUserByClerkIdMock,
  revalidatePathMock,
  connectToDatabaseMock,
  getFollowingListMock,
  getOrCreateDirectConversationMock,
  createMessageInConversationMock,
  getPaginatedConversationsForUserMock,
  getPaginatedMessagesMock,
  markConversationAsReadMock,
  updateMessageRequestStatusMock,
  deleteMessageForMeMock,
  softDeleteMessageMock,
  deleteConversationForUserMock,
  conversationFindByIdMock,
  conversationUpdateOneMock,
  conversationFindOneAndUpdateMock,
  messageUpdateManyMock,
  userFindMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  connectToDatabaseMock: vi.fn(),
  getFollowingListMock: vi.fn(),
  getOrCreateDirectConversationMock: vi.fn(),
  createMessageInConversationMock: vi.fn(),
  getPaginatedConversationsForUserMock: vi.fn(),
  getPaginatedMessagesMock: vi.fn(),
  markConversationAsReadMock: vi.fn(),
  updateMessageRequestStatusMock: vi.fn(),
  deleteMessageForMeMock: vi.fn(),
  softDeleteMessageMock: vi.fn(),
  deleteConversationForUserMock: vi.fn(),
  conversationFindByIdMock: vi.fn(),
  conversationUpdateOneMock: vi.fn(),
  conversationFindOneAndUpdateMock: vi.fn(),
  messageUpdateManyMock: vi.fn(),
  userFindMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: currentUserMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/database/index", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/follow.actions", () => ({
  getFollowingList: getFollowingListMock,
}));

vi.mock("@/database/actions/message.actions", () => ({
  getOrCreateDirectConversation: getOrCreateDirectConversationMock,
  createMessageInConversation: createMessageInConversationMock,
  getPaginatedConversationsForUser: getPaginatedConversationsForUserMock,
  getPaginatedMessages: getPaginatedMessagesMock,
  markConversationAsRead: markConversationAsReadMock,
  updateMessageRequestStatus: updateMessageRequestStatusMock,
  deleteMessageForMe: deleteMessageForMeMock,
  softDeleteMessage: softDeleteMessageMock,
  deleteConversationForUser: deleteConversationForUserMock,
}));

vi.mock("@/database/models/conversation.model", () => ({
  default: {
    findById: conversationFindByIdMock,
    updateOne: conversationUpdateOneMock,
    findOneAndUpdate: conversationFindOneAndUpdateMock,
  },
}));

vi.mock("@/database/models/message.model", () => ({
  default: {
    updateMany: messageUpdateManyMock,
  },
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    find: userFindMock,
  },
}));

import {
  addGroupParticipantsAction,
  deleteConversationAction,
  deleteMessageForMeAction,
  fetchMoreConversationsAction,
  fetchMoreMessagesAction,
  leaveConversationAction,
  markConversationDeliveredAction,
  markConversationReadAction,
  respondToGroupInviteAction,
  respondToMessageRequestAction,
  sendMessageAction,
  startDirectConversationAction,
  unsendMessageAction,
  updateGroupTitleAction,
} from "@/lib/actions/message.actions";

describe("lib/actions/message.actions", () => {
  const userId = new Types.ObjectId();
  const targetId = new Types.ObjectId();
  const publicId = new Types.ObjectId();
  const privateId = new Types.ObjectId();
  const convId = new Types.ObjectId();
  const msgId = new Types.ObjectId();
  const convCursor = {
    lastMessageAt: "2026-12-26T12:00:00.000Z",
    id: String(convId),
  };
  const msgCursor = {
    createdAt: "2026-12-26T12:00:00.000Z",
    id: String(msgId),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    currentUserMock.mockResolvedValue({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValue({ _id: userId });
    connectToDatabaseMock.mockResolvedValue(undefined);
  });

  describe("startDirectConversationAction", () => {
    it("handles unauthenticated, null conversation, Error/non-Error throws, and success", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        startDirectConversationAction(String(targetId)),
      ).resolves.toEqual({
        success: false,
        message: "Please sign in to send messages.",
      });

      getOrCreateDirectConversationMock.mockResolvedValueOnce(null);
      await expect(
        startDirectConversationAction(String(targetId)),
      ).resolves.toEqual({
        success: false,
        message: "Unable to open conversation.",
      });

      getOrCreateDirectConversationMock.mockRejectedValueOnce(
        new Error("Blocked"),
      );
      await expect(
        startDirectConversationAction(String(targetId)),
      ).resolves.toEqual({ success: false, message: "Blocked" });

      getOrCreateDirectConversationMock.mockRejectedValueOnce("unexpected");
      await expect(
        startDirectConversationAction(String(targetId)),
      ).resolves.toEqual({
        success: false,
        message: "Unable to start conversation.",
      });

      getOrCreateDirectConversationMock.mockResolvedValueOnce({ _id: convId });
      await expect(
        startDirectConversationAction(String(targetId)),
      ).resolves.toEqual({
        success: true,
        conversationId: String(convId),
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/conversations");
    });
  });

  describe("sendMessageAction", () => {
    it("handles unauthenticated, Error/non-Error failure, and success", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(sendMessageAction(String(convId), "Hi")).resolves.toEqual({
        success: false,
        message: "Please sign in to send messages.",
      });

      createMessageInConversationMock.mockRejectedValueOnce(new Error("Empty"));
      await expect(sendMessageAction(String(convId), "")).resolves.toEqual({
        success: false,
        message: "Empty",
      });

      createMessageInConversationMock.mockRejectedValueOnce("unexpected");
      await expect(sendMessageAction(String(convId), "Hi")).resolves.toEqual({
        success: false,
        message: "Failed to send message.",
      });

      const msg = { id: String(msgId), text: "Hi" };
      createMessageInConversationMock.mockResolvedValueOnce(msg);
      await expect(sendMessageAction(String(convId), "Hi")).resolves.toEqual({
        success: true,
        message: msg,
      });
      expect(revalidatePathMock).toHaveBeenCalledWith(
        `/conversations/${String(convId)}`,
      );
    });
  });

  describe("fetchMoreConversationsAction & fetchMoreMessagesAction", () => {
    it("handles auth failure, error fallback, and success for conversations", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        fetchMoreConversationsAction("inbox", convCursor),
      ).resolves.toMatchObject({ success: false, conversations: [] });

      getPaginatedConversationsForUserMock.mockRejectedValueOnce(
        new Error("DB"),
      );
      await expect(
        fetchMoreConversationsAction("requests", convCursor),
      ).resolves.toMatchObject({ success: false });

      getPaginatedConversationsForUserMock.mockResolvedValueOnce({
        conversations: [{ id: "c1" }],
        nextCursor: null,
        hasMore: false,
      });
      await expect(
        fetchMoreConversationsAction("inbox", convCursor, 10),
      ).resolves.toMatchObject({
        success: true,
        conversations: [{ id: "c1" }],
      });
    });

    it("handles auth failure, error fallback, and success for messages", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        fetchMoreMessagesAction(String(convId), msgCursor),
      ).resolves.toMatchObject({ success: false, messages: [] });

      getPaginatedMessagesMock.mockRejectedValueOnce(new Error("DB"));
      await expect(
        fetchMoreMessagesAction(String(convId), msgCursor),
      ).resolves.toMatchObject({ success: false });

      getPaginatedMessagesMock.mockResolvedValueOnce({
        messages: [{ id: "m1" }],
        nextCursor: null,
        hasMore: false,
      });
      await expect(
        fetchMoreMessagesAction(String(convId), msgCursor, 15),
      ).resolves.toMatchObject({
        success: true,
        messages: [{ id: "m1" }],
      });
    });
  });

  describe("read & delivery receipts", () => {
    it("markConversationReadAction handles auth, success, and catch", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(markConversationReadAction(String(convId))).resolves.toEqual(
        { success: false },
      );

      markConversationAsReadMock.mockResolvedValueOnce(undefined);
      await expect(markConversationReadAction(String(convId))).resolves.toEqual(
        { success: true },
      );

      markConversationAsReadMock.mockRejectedValueOnce(new Error("fail"));
      await expect(markConversationReadAction(String(convId))).resolves.toEqual(
        { success: false },
      );
    });

    it("markConversationDeliveredAction validates ids, updates messages, and handles errors", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        markConversationDeliveredAction(String(convId)),
      ).resolves.toEqual({ success: false });

      await expect(markConversationDeliveredAction("bad-id")).resolves.toEqual({
        success: false,
      });

      messageUpdateManyMock.mockResolvedValueOnce({ modifiedCount: 2 });
      await expect(
        markConversationDeliveredAction(String(convId)),
      ).resolves.toEqual({ success: true });
      expect(messageUpdateManyMock).toHaveBeenCalledWith(
        {
          conversationId: convId,
          senderId: { $ne: userId },
        },
        {
          $addToSet: { deliveredTo: userId },
        },
      );

      messageUpdateManyMock.mockRejectedValueOnce(new Error("boom"));
      await expect(
        markConversationDeliveredAction(String(convId)),
      ).resolves.toEqual({ success: false });
    });
  });

  describe("request, delete, unsend, and deleteConversation actions", () => {
    it("respondToMessageRequestAction covers auth, Error/non-Error, and success", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        respondToMessageRequestAction(String(convId), "accept"),
      ).resolves.toEqual({ success: false, message: "Please sign in." });

      updateMessageRequestStatusMock.mockRejectedValueOnce(new Error("Denied"));
      await expect(
        respondToMessageRequestAction(String(convId), "decline"),
      ).resolves.toEqual({ success: false, message: "Denied" });

      updateMessageRequestStatusMock.mockRejectedValueOnce("unexpected");
      await expect(
        respondToMessageRequestAction(String(convId), "decline"),
      ).resolves.toEqual({
        success: false,
        message: "Unable to update request.",
      });

      updateMessageRequestStatusMock.mockResolvedValueOnce({
        status: "active",
      });
      await expect(
        respondToMessageRequestAction(String(convId), "accept"),
      ).resolves.toEqual({ success: true, status: "active" });
    });

    it("deleteMessageForMeAction covers auth, Error/non-Error, and success", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        deleteMessageForMeAction(String(msgId), String(convId)),
      ).resolves.toEqual({ success: false, message: "Please sign in." });

      deleteMessageForMeMock.mockRejectedValueOnce(new Error("Nope"));
      await expect(
        deleteMessageForMeAction(String(msgId), String(convId)),
      ).resolves.toEqual({ success: false, message: "Nope" });

      deleteMessageForMeMock.mockRejectedValueOnce("unexpected");
      await expect(
        deleteMessageForMeAction(String(msgId), String(convId)),
      ).resolves.toEqual({
        success: false,
        message: "Unable to delete message.",
      });

      deleteMessageForMeMock.mockResolvedValueOnce({
        conversationDeleted: true,
      });
      await expect(
        deleteMessageForMeAction(String(msgId), String(convId)),
      ).resolves.toEqual({ success: true, conversationDeleted: true });
    });

    it("unsendMessageAction covers auth, Error/non-Error, and success", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        unsendMessageAction(String(msgId), String(convId)),
      ).resolves.toEqual({ success: false, message: "Please sign in." });

      softDeleteMessageMock.mockRejectedValueOnce(new Error("Too late"));
      await expect(
        unsendMessageAction(String(msgId), String(convId)),
      ).resolves.toEqual({ success: false, message: "Too late" });

      softDeleteMessageMock.mockRejectedValueOnce("unexpected");
      await expect(
        unsendMessageAction(String(msgId), String(convId)),
      ).resolves.toEqual({
        success: false,
        message: "Unable to unsend message.",
      });

      softDeleteMessageMock.mockResolvedValueOnce({
        id: String(msgId),
        isDeleted: true,
      });
      await expect(
        unsendMessageAction(String(msgId), String(convId)),
      ).resolves.toEqual({
        success: true,
        id: String(msgId),
        isDeleted: true,
      });
    });

    it("deleteConversationAction covers auth, Error/non-Error, and success", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(deleteConversationAction(String(convId))).resolves.toEqual({
        success: false,
        message: "Please sign in.",
      });

      deleteConversationForUserMock.mockRejectedValueOnce(new Error("Missing"));
      await expect(deleteConversationAction(String(convId))).resolves.toEqual({
        success: false,
        message: "Missing",
      });

      deleteConversationForUserMock.mockRejectedValueOnce("unexpected");
      await expect(deleteConversationAction(String(convId))).resolves.toEqual({
        success: false,
        message: "Unable to delete conversation.",
      });

      deleteConversationForUserMock.mockResolvedValueOnce({
        id: String(convId),
        deleted: true,
      });
      await expect(deleteConversationAction(String(convId))).resolves.toEqual({
        success: true,
        id: String(convId),
        deleted: true,
      });
    });
  });

  describe("group actions", () => {
    it("addGroupParticipantsAction validates auth, id, membership, following, splits public/private, and handles errors", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        addGroupParticipantsAction(String(convId), [String(targetId)]),
      ).resolves.toEqual({ success: false, message: "Please sign in." });

      await expect(
        addGroupParticipantsAction("bad", [String(targetId)]),
      ).resolves.toEqual({
        success: false,
        message: "Invalid conversation.",
      });

      conversationFindByIdMock.mockResolvedValueOnce(null);
      await expect(
        addGroupParticipantsAction(String(convId), [String(targetId)]),
      ).resolves.toEqual({
        success: false,
        message: "Conversation not found.",
      });

      conversationFindByIdMock.mockResolvedValueOnce({
        _id: convId,
        participants: [targetId],
      });
      await expect(
        addGroupParticipantsAction(String(convId), [String(targetId)]),
      ).resolves.toEqual({
        success: false,
        message: "Not a member of this chat.",
      });

      conversationFindByIdMock.mockResolvedValueOnce({
        _id: convId,
        participants: [userId],
      });
      getFollowingListMock.mockResolvedValueOnce([]);
      await expect(
        addGroupParticipantsAction(String(convId), [String(targetId)]),
      ).resolves.toEqual({
        success: false,
        message: "You can only add accounts you follow.",
      });

      // Adds new public user + private user, skips existing participant, keeps existing title when omitted
      conversationFindByIdMock.mockResolvedValueOnce({
        _id: convId,
        title: "Old Title",
        participants: [userId, targetId],
        pendingParticipants: [privateId],
        adminIds: [userId],
      });
      getFollowingListMock.mockResolvedValueOnce([
        { _id: String(targetId) },
        { _id: String(publicId) },
        { _id: String(privateId) },
      ]);
      userFindMock.mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValueOnce([
            { _id: targetId, isPrivate: false },
            { _id: publicId, isPrivate: false },
            { _id: privateId, isPrivate: true },
          ]),
        }),
      });
      conversationUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });

      await expect(
        addGroupParticipantsAction(String(convId), [
          String(targetId),
          String(publicId),
          String(privateId),
        ]),
      ).resolves.toEqual({
        success: true,
        addedPublicIds: [String(publicId)],
        pendingPrivateIds: [String(privateId)],
      });
      expect(conversationUpdateOneMock).toHaveBeenCalledWith(
        { _id: convId },
        expect.objectContaining({
          $set: expect.objectContaining({
            type: "group",
            isGroup: true,
            title: "Old Title",
            status: "active",
          }),
        }),
      );

      // Custom title and undefined pendingParticipants/adminIds
      conversationFindByIdMock.mockResolvedValueOnce({
        _id: convId,
        participants: [userId],
      });
      getFollowingListMock.mockResolvedValueOnce([{ _id: String(publicId) }]);
      userFindMock.mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi
            .fn()
            .mockResolvedValueOnce([{ _id: publicId, isPrivate: false }]),
        }),
      });
      conversationUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });

      await expect(
        addGroupParticipantsAction(
          String(convId),
          [String(publicId)],
          "  New Squad  ",
        ),
      ).resolves.toEqual({
        success: true,
        addedPublicIds: [String(publicId)],
        pendingPrivateIds: [],
      });

      // Error and non-Error throws
      conversationFindByIdMock.mockRejectedValueOnce(new Error("DB error"));
      await expect(
        addGroupParticipantsAction(String(convId), [String(publicId)]),
      ).resolves.toEqual({ success: false, message: "DB error" });

      conversationFindByIdMock.mockRejectedValueOnce("unexpected");
      await expect(
        addGroupParticipantsAction(String(convId), [String(publicId)]),
      ).resolves.toEqual({
        success: false,
        message: "Unable to add participants.",
      });
    });

    it("updateGroupTitleAction handles auth, invalid id, missing conv, errors, and success", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        updateGroupTitleAction(String(convId), "Team"),
      ).resolves.toEqual({ success: false, message: "Please sign in." });

      await expect(updateGroupTitleAction("bad", "Team")).resolves.toEqual({
        success: false,
        message: "Invalid conversation.",
      });

      conversationFindOneAndUpdateMock.mockResolvedValueOnce(null);
      await expect(
        updateGroupTitleAction(String(convId), "Team"),
      ).resolves.toEqual({
        success: false,
        message: "Conversation not found.",
      });

      conversationFindOneAndUpdateMock.mockResolvedValueOnce({ _id: convId });
      await expect(
        updateGroupTitleAction(String(convId), "   "),
      ).resolves.toEqual({ success: true, title: null });

      conversationFindOneAndUpdateMock.mockResolvedValueOnce({ _id: convId });
      await expect(
        updateGroupTitleAction(String(convId), "  Design Team  "),
      ).resolves.toEqual({ success: true, title: "Design Team" });

      conversationFindOneAndUpdateMock.mockRejectedValueOnce(
        new Error("Title failed"),
      );
      await expect(
        updateGroupTitleAction(String(convId), "Team"),
      ).resolves.toEqual({ success: false, message: "Title failed" });

      conversationFindOneAndUpdateMock.mockRejectedValueOnce("unexpected");
      await expect(
        updateGroupTitleAction(String(convId), "Team"),
      ).resolves.toEqual({
        success: false,
        message: "Unable to update group title.",
      });
    });

    it("respondToGroupInviteAction handles auth, invalid id, missing conv, approve/decline, and errors", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(
        respondToGroupInviteAction(String(convId), "approve"),
      ).resolves.toEqual({ success: false, message: "Please sign in." });

      await expect(
        respondToGroupInviteAction("bad", "approve"),
      ).resolves.toEqual({
        success: false,
        message: "Invalid conversation.",
      });

      conversationFindByIdMock.mockResolvedValueOnce(null);
      await expect(
        respondToGroupInviteAction(String(convId), "approve"),
      ).resolves.toEqual({
        success: false,
        message: "Conversation not found.",
      });

      const saveMock = vi.fn().mockResolvedValue(undefined);
      const convDoc = {
        _id: convId,
        participants: [targetId],
        pendingParticipants: [userId],
        type: "direct",
        isGroup: false,
        save: saveMock,
      };

      conversationFindByIdMock.mockResolvedValueOnce(convDoc);
      await expect(
        respondToGroupInviteAction(String(convId), "approve"),
      ).resolves.toEqual({ success: true });
      expect(convDoc.isGroup).toBe(true);
      expect(convDoc.pendingParticipants).toEqual([]);
      expect(convDoc.participants).toContainEqual(userId);

      // Approving again when already a participant doesn't duplicate
      convDoc.pendingParticipants = [userId];
      conversationFindByIdMock.mockResolvedValueOnce(convDoc);
      await expect(
        respondToGroupInviteAction(String(convId), "approve"),
      ).resolves.toEqual({ success: true });
      expect(convDoc.participants).toHaveLength(2);

      convDoc.pendingParticipants = [userId];
      conversationFindByIdMock.mockResolvedValueOnce(convDoc);
      await expect(
        respondToGroupInviteAction(String(convId), "decline"),
      ).resolves.toEqual({ success: true });
      expect(convDoc.pendingParticipants).toEqual([]);
      expect(saveMock).toHaveBeenCalledTimes(3);

      conversationFindByIdMock.mockRejectedValueOnce(new Error("Invite err"));
      await expect(
        respondToGroupInviteAction(String(convId), "approve"),
      ).resolves.toEqual({ success: false, message: "Invite err" });

      conversationFindByIdMock.mockRejectedValueOnce("unexpected");
      await expect(
        respondToGroupInviteAction(String(convId), "approve"),
      ).resolves.toEqual({
        success: false,
        message: "Unable to respond to group invite.",
      });
    });

    it("leaveConversationAction handles auth, invalid id, missing conv, remaining/empty participants, and errors", async () => {
      currentUserMock.mockResolvedValueOnce(null);
      await expect(leaveConversationAction(String(convId))).resolves.toEqual({
        success: false,
        message: "Please sign in.",
      });

      await expect(leaveConversationAction("bad")).resolves.toEqual({
        success: false,
        message: "Invalid conversation.",
      });

      conversationFindByIdMock.mockResolvedValueOnce(null);
      await expect(leaveConversationAction(String(convId))).resolves.toEqual({
        success: false,
        message: "Conversation not found.",
      });

      // Leaving when another participant remains keeps status active
      const saveActiveMock = vi.fn().mockResolvedValue(undefined);
      const activeConv = {
        _id: convId,
        status: "active",
        participants: [userId, targetId],
        adminIds: [userId],
        pendingParticipants: [],
        save: saveActiveMock,
      };
      conversationFindByIdMock.mockResolvedValueOnce(activeConv);
      await expect(leaveConversationAction(String(convId))).resolves.toEqual({
        success: true,
      });
      expect(activeConv.status).toBe("active");
      expect(activeConv.participants).toEqual([targetId]);

      // Leaving when last participant marks declined
      const saveEmptyMock = vi.fn().mockResolvedValue(undefined);
      const emptyConv = {
        _id: convId,
        status: "active",
        participants: [userId],
        adminIds: [userId],
        pendingParticipants: [userId],
        save: saveEmptyMock,
      };
      conversationFindByIdMock.mockResolvedValueOnce(emptyConv);
      await expect(leaveConversationAction(String(convId))).resolves.toEqual({
        success: true,
      });
      expect(emptyConv.participants).toEqual([]);
      expect(emptyConv.adminIds).toEqual([]);
      expect(emptyConv.status).toBe("declined");

      conversationFindByIdMock.mockRejectedValueOnce(new Error("Leave err"));
      await expect(leaveConversationAction(String(convId))).resolves.toEqual({
        success: false,
        message: "Leave err",
      });

      conversationFindByIdMock.mockRejectedValueOnce("unexpected");
      await expect(leaveConversationAction(String(convId))).resolves.toEqual({
        success: false,
        message: "Unable to leave conversation.",
      });
    });
  });
});
