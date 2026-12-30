import mongoose, { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  userFindByIdMock,
  followExistsMock,
  conversationFindOneMock,
  conversationFindByIdMock,
  conversationFindMock,
  conversationCreateMock,
  conversationExistsMock,
  conversationUpdateOneMock,
  conversationFindOneAndUpdateMock,
  messageFindMock,
  messageFindOneMock,
  messageFindOneAndUpdateMock,
  messageCountDocumentsMock,
  messageCreateMock,
  messageUpdateManyMock,
  selectMock,
  populateMock,
  sortMock,
  limitMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  userFindByIdMock: vi.fn(),
  followExistsMock: vi.fn(),
  conversationFindOneMock: vi.fn(),
  conversationFindByIdMock: vi.fn(),
  conversationFindMock: vi.fn(),
  conversationCreateMock: vi.fn(),
  conversationExistsMock: vi.fn(),
  conversationUpdateOneMock: vi.fn(),
  conversationFindOneAndUpdateMock: vi.fn(),
  messageFindMock: vi.fn(),
  messageFindOneMock: vi.fn(),
  messageFindOneAndUpdateMock: vi.fn(),
  messageCountDocumentsMock: vi.fn(),
  messageCreateMock: vi.fn(),
  messageUpdateManyMock: vi.fn(),
  selectMock: vi.fn(),
  populateMock: vi.fn(),
  sortMock: vi.fn(),
  limitMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findById: userFindByIdMock,
  },
}));

vi.mock("@/database/models/follow.model", () => ({
  default: {
    exists: followExistsMock,
  },
}));

vi.mock("@/database/models/conversation.model", () => ({
  default: {
    findOne: conversationFindOneMock,
    findById: conversationFindByIdMock,
    find: conversationFindMock,
    create: conversationCreateMock,
    exists: conversationExistsMock,
    updateOne: conversationUpdateOneMock,
    findOneAndUpdate: conversationFindOneAndUpdateMock,
  },
}));

vi.mock("@/database/models/message.model", () => ({
  default: {
    find: messageFindMock,
    findOne: messageFindOneMock,
    findOneAndUpdate: messageFindOneAndUpdateMock,
    countDocuments: messageCountDocumentsMock,
    create: messageCreateMock,
    updateMany: messageUpdateManyMock,
  },
}));

import {
  createMessageInConversation,
  deleteConversationForUser,
  deleteMessageForMe,
  getConversationByIdForUser,
  getConversationsForUser,
  getOrCreateDirectConversation,
  getPaginatedConversationsForUser,
  getPaginatedMessages,
  getUnreadMessagesCount,
  markConversationAsRead,
  resolveInitialConversationStatus,
  softDeleteMessage,
  updateMessageRequestStatus,
} from "@/database/actions/message.actions";

describe("database/actions/message.actions", () => {
  const userA = new Types.ObjectId();
  const userB = new Types.ObjectId();
  const convId = new Types.ObjectId();
  const msgId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    messageUpdateManyMock.mockResolvedValue({ modifiedCount: 0 });
    conversationUpdateOneMock.mockResolvedValue({ modifiedCount: 1 });

    userFindByIdMock.mockReturnValue({ select: selectMock });
    selectMock.mockReturnValue({ lean: leanMock });

    conversationFindByIdMock.mockReturnValue({ populate: populateMock });
    conversationFindOneMock.mockReturnValue({ populate: populateMock });
    conversationFindMock.mockReturnValue({
      sort: sortMock,
      limit: limitMock,
      populate: populateMock,
      select: selectMock,
    });
    conversationFindOneAndUpdateMock.mockReturnValue({ lean: leanMock });

    messageFindMock.mockReturnValue({ sort: sortMock });
    messageFindOneMock.mockReturnValue({ sort: sortMock });

    sortMock.mockReturnValue({
      limit: limitMock,
      populate: populateMock,
      select: selectMock,
      lean: leanMock,
    });
    limitMock.mockReturnValue({
      populate: populateMock,
      lean: leanMock,
    });
    populateMock.mockReturnValue({
      populate: populateMock,
      lean: leanMock,
    });
  });

  describe("resolveInitialConversationStatus", () => {
    it("throws when recipient does not exist", async () => {
      leanMock.mockResolvedValueOnce(null);

      await expect(
        resolveInitialConversationStatus(userA, userB),
      ).rejects.toThrow("Recipient not found.");
    });

    it("returns pending when recipient is private", async () => {
      leanMock.mockResolvedValueOnce({ _id: userB, isPrivate: true });

      const status = await resolveInitialConversationStatus(userA, userB);

      expect(status).toBe("pending");
      expect(followExistsMock).not.toHaveBeenCalled();
    });

    it("returns active when recipient is public and follows sender", async () => {
      leanMock.mockResolvedValueOnce({ _id: userB, isPrivate: false });
      followExistsMock
        .mockResolvedValueOnce({ _id: new Types.ObjectId() })
        .mockResolvedValueOnce(null);

      const status = await resolveInitialConversationStatus(userA, userB);

      expect(status).toBe("active");
    });

    it("returns active when recipient is public and sender follows recipient", async () => {
      leanMock.mockResolvedValueOnce({ _id: userB, isPrivate: false });
      followExistsMock
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ _id: new Types.ObjectId() });

      const status = await resolveInitialConversationStatus(userA, userB);

      expect(status).toBe("active");
    });

    it("returns pending when neither user follows the other", async () => {
      leanMock.mockResolvedValueOnce({ _id: userB, isPrivate: false });
      followExistsMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      const status = await resolveInitialConversationStatus(userA, userB);

      expect(status).toBe("pending");
    });
  });

  describe("getOrCreateDirectConversation", () => {
    it("throws when trying to start a conversation with yourself", async () => {
      await expect(getOrCreateDirectConversation(userA, userA)).rejects.toThrow(
        "You cannot start a conversation with yourself.",
      );
    });

    it("returns existing active conversation without saving and handles non-array deletedFor", async () => {
      const saveMock = vi.fn();
      const existingDoc = {
        _id: convId,
        status: "active",
        deletedFor: null,
        unreadCounts: new Map<string, number>(),
        save: saveMock,
      };
      const populated = { _id: convId, status: "active", participants: [] };

      conversationFindOneMock.mockResolvedValueOnce(existingDoc);
      leanMock.mockResolvedValueOnce(populated);

      const result = await getOrCreateDirectConversation(
        String(userA),
        String(userB),
      );

      expect(saveMock).not.toHaveBeenCalled();
      expect(result).toEqual(populated);
    });

    it("keeps pending conversation pending when no follow edge exists", async () => {
      const saveMock = vi.fn();
      const existingDoc = {
        _id: convId,
        status: "pending",
        deletedFor: [],
        unreadCounts: new Map<string, number>(),
        save: saveMock,
      };
      const populated = { _id: convId, status: "pending", participants: [] };

      conversationFindOneMock.mockResolvedValueOnce(existingDoc);
      leanMock
        .mockResolvedValueOnce({ _id: userB, isPrivate: false })
        .mockResolvedValueOnce(populated);
      followExistsMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await getOrCreateDirectConversation(userA, userB);

      expect(existingDoc.status).toBe("pending");
      expect(saveMock).not.toHaveBeenCalled();
    });

    it("auto-promotes an existing pending conversation to active when follow edge exists", async () => {
      const saveMock = vi.fn().mockResolvedValue(undefined);
      const existingDoc = {
        _id: convId,
        status: "pending",
        acceptedAt: null as Date | null,
        deletedFor: [],
        unreadCounts: new Map<string, number>(),
        save: saveMock,
      };
      const populated = { _id: convId, status: "active", participants: [] };

      conversationFindOneMock.mockResolvedValueOnce(existingDoc);
      leanMock
        .mockResolvedValueOnce({ _id: userB, isPrivate: false })
        .mockResolvedValueOnce(populated);
      followExistsMock
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ _id: new Types.ObjectId() });

      const result = await getOrCreateDirectConversation(userA, userB);

      expect(existingDoc.status).toBe("active");
      expect(existingDoc.acceptedAt).toBeInstanceOf(Date);
      expect(saveMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual(populated);
    });

    it("restores a soft-deleted conversation for the current user and resets unread count", async () => {
      const saveMock = vi.fn().mockResolvedValue(undefined);
      const unreadCounts = new Map<string, number>([[String(userA), 5]]);
      const existingDoc = {
        _id: convId,
        status: "declined",
        initiatedBy: userB,
        acceptedAt: null as Date | null,
        deletedFor: [userA],
        unreadCounts,
        save: saveMock,
      };
      const populated = { _id: convId, status: "active", participants: [] };

      conversationFindOneMock.mockResolvedValueOnce(existingDoc);
      leanMock
        .mockResolvedValueOnce({ _id: userB, isPrivate: false })
        .mockResolvedValueOnce(populated);
      followExistsMock
        .mockResolvedValueOnce({ _id: new Types.ObjectId() })
        .mockResolvedValueOnce(null);

      await getOrCreateDirectConversation(userA, userB);

      expect(existingDoc.deletedFor).toEqual([]);
      expect(existingDoc.status).toBe("active");
      expect(String(existingDoc.initiatedBy)).toBe(String(userA));
      expect(unreadCounts.get(String(userA))).toBe(0);
      expect(saveMock).toHaveBeenCalledTimes(1);
    });

    it("creates a new direct conversation when none exists", async () => {
      const populated = { _id: convId, status: "pending", participants: [] };
      conversationFindOneMock.mockResolvedValueOnce(null);
      leanMock
        .mockResolvedValueOnce({ _id: userB, isPrivate: true })
        .mockResolvedValueOnce(populated);
      conversationCreateMock.mockResolvedValueOnce({ _id: convId });

      const result = await getOrCreateDirectConversation(userA, userB);

      expect(conversationCreateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "direct",
          status: "pending",
          acceptedAt: null,
        }),
      );
      expect(result).toEqual(populated);
    });
  });

  describe("getConversationsForUser & getPaginatedConversationsForUser", () => {
    it("maps inbox bucket with fallback unreadCounts and null otherUser", async () => {
      leanMock.mockResolvedValueOnce([
        {
          _id: convId,
          status: "active",
          initiatedBy: userA,
          lastMessageAt: null,
          lastMessagePreview: "",
          lastMessageSenderId: null,
          unreadCounts: null,
          participants: [{ _id: userA, name: "Me", username: "me" }],
        },
      ]);

      const inbox = await getConversationsForUser(userA, "inbox");

      expect(inbox).toEqual([
        {
          id: String(convId),
          status: "active",
          initiatedBy: String(userA),
          isRequestFromOther: false,
          isGroup: false,
          groupTitle: null,
          memberCount: 1,
          lastMessageAt: null,
          lastMessagePreview: "",
          lastMessageSenderId: null,
          unreadCount: 0,
          otherUser: null,
        },
      ]);
    });

    it("maps inbox and requests buckets including Map and plain object unreadCounts", async () => {
      const lastMessageAt = new Date("2026-12-26T10:00:00.000Z");
      leanMock.mockResolvedValueOnce([
        {
          _id: convId,
          status: "pending",
          initiatedBy: userB,
          lastMessageAt,
          lastMessagePreview: "Hey",
          lastMessageSenderId: userB,
          unreadCounts: new Map([[String(userA), 2]]),
          participants: [
            { _id: userA, name: "Me", username: "me" },
            {
              _id: userB,
              name: "Other",
              username: "other",
              image: "/o.png",
              isPrivate: true,
            },
          ],
        },
      ]);

      const requests = await getConversationsForUser(userA, "requests");

      expect(requests).toEqual([
        {
          id: String(convId),
          status: "pending",
          initiatedBy: String(userB),
          isRequestFromOther: true,
          isGroup: false,
          groupTitle: null,
          memberCount: 2,
          lastMessageAt: lastMessageAt.toISOString(),
          lastMessagePreview: "Hey",
          lastMessageSenderId: String(userB),
          unreadCount: 2,
          otherUser: {
            id: String(userB),
            name: "Other",
            username: "other",
            image: "/o.png",
            isPrivate: true,
          },
        },
      ]);
    });

    it("paginates conversations with cursor and hasMore", async () => {
      const d1 = new Date("2026-12-26T12:00:00.000Z");
      const d2 = new Date("2026-12-26T11:00:00.000Z");
      const id2 = new Types.ObjectId();

      leanMock.mockResolvedValueOnce([
        {
          _id: convId,
          status: "active",
          initiatedBy: userA,
          lastMessageAt: d1,
          lastMessagePreview: "Hi",
          lastMessageSenderId: userA,
          unreadCounts: { [String(userA)]: 0 },
          participants: [{ _id: userA, name: "Me", username: "me" }],
        },
        {
          _id: id2,
          status: "active",
          initiatedBy: userA,
          lastMessageAt: d2,
          lastMessagePreview: "Older",
          lastMessageSenderId: userA,
          unreadCounts: {},
          participants: [],
        },
      ]);

      const page = await getPaginatedConversationsForUser(userA, "inbox", {
        limit: 1,
        cursor: { lastMessageAt: d1.toISOString(), id: String(convId) },
      });

      expect(page.hasMore).toBe(true);
      expect(page.nextCursor).toEqual({
        lastMessageAt: d1.toISOString(),
        id: String(convId),
      });
      expect(page.conversations).toHaveLength(1);
    });

    it("paginates requests bucket without cursor and reports hasMore: false", async () => {
      leanMock.mockResolvedValueOnce([
        {
          _id: convId,
          status: "pending",
          initiatedBy: userB,
          lastMessageAt: null,
          lastMessagePreview: "",
          lastMessageSenderId: null,
          unreadCounts: new Map(),
          participants: [{ _id: userB, name: "Other", username: "other" }],
        },
      ]);

      const page = await getPaginatedConversationsForUser(userA, "requests");

      expect(page.hasMore).toBe(false);
      expect(page.nextCursor).toBeNull();
      expect(page.conversations[0]?.otherUser?.image).toBe("");
    });
  });

  describe("getConversationByIdForUser", () => {
    it("returns null for invalid ObjectId or missing conversation", async () => {
      const invalidResult = await getConversationByIdForUser("bad-id", userA);
      expect(invalidResult).toBeNull();
      expect(conversationFindOneMock).not.toHaveBeenCalled();

      leanMock.mockResolvedValueOnce(null);
      const missingResult = await getConversationByIdForUser(
        String(convId),
        userA,
      );
      expect(missingResult).toBeNull();
    });

    it("returns mapped conversation when found", async () => {
      leanMock.mockResolvedValueOnce({
        _id: convId,
        status: "active",
        initiatedBy: userA,
        lastMessageAt: null,
        participants: [
          { _id: userA, name: "Me", username: "me" },
          { _id: userB, name: "Bob", username: "bob", isPrivate: false },
        ],
        pendingParticipants: [],
      });

      const result = await getConversationByIdForUser(String(convId), userA);

      expect(result).toMatchObject({
        id: String(convId),
        status: "active",
        initiatedBy: String(userA),
        isRequestFromOther: false,
        lastMessageAt: null,
        otherUser: {
          id: String(userB),
          name: "Bob",
          username: "bob",
          image: "",
          isPrivate: false,
        },
      });
    });
  });

  describe("getPaginatedMessages", () => {
    it("throws when user does not have access", async () => {
      conversationExistsMock.mockResolvedValueOnce(null);

      await expect(getPaginatedMessages(String(convId), userA)).rejects.toThrow(
        "Conversation not found.",
      );
    });

    it("returns messages without cursor and with hasMore: false", async () => {
      conversationExistsMock.mockResolvedValueOnce({ _id: convId });
      const t1 = new Date("2026-12-26T12:00:00.000Z");

      leanMock.mockResolvedValueOnce([
        {
          _id: msgId,
          conversationId: convId,
          senderId: userA,
          text: "Hi",
          media: undefined,
          deletedAt: null,
          createdAt: t1,
        },
      ]);

      const page = await getPaginatedMessages(String(convId), userA);

      expect(page.hasMore).toBe(false);
      expect(page.nextCursor).toBeNull();
      expect(page.messages[0]).toMatchObject({
        id: String(msgId),
        text: "Hi",
        media: [],
        isDeleted: false,
      });
    });

    it("returns chronological messages, redacts deleted text/media, and computes nextCursor", async () => {
      conversationExistsMock.mockResolvedValueOnce({ _id: convId });
      const t1 = new Date("2026-12-26T12:00:00.000Z");
      const t2 = new Date("2026-12-26T11:00:00.000Z");
      const olderMsgId = new Types.ObjectId();

      leanMock.mockResolvedValueOnce([
        {
          _id: msgId,
          conversationId: convId,
          senderId: userA,
          text: "Deleted msg",
          media: [{ url: "u", key: "k" }],
          deletedAt: t1,
          createdAt: t1,
        },
        {
          _id: olderMsgId,
          conversationId: convId,
          senderId: userB,
          text: "Older msg",
          media: [],
          deletedAt: null,
          createdAt: t2,
        },
      ]);

      const page = await getPaginatedMessages(String(convId), userA, {
        limit: 1,
        cursor: { createdAt: t1.toISOString(), id: String(msgId) },
      });

      expect(page.hasMore).toBe(true);
      expect(page.nextCursor).toEqual({
        createdAt: t1.toISOString(),
        id: String(msgId),
      });
      expect(page.messages[0]).toMatchObject({
        id: String(msgId),
        text: "",
        media: [],
        isDeleted: true,
      });
    });
  });

  describe("createMessageInConversation", () => {
    it("throws on empty message", async () => {
      await expect(
        createMessageInConversation({
          conversationId: String(convId),
          senderId: userA,
          text: "   ",
        }),
      ).rejects.toThrow("Message cannot be empty.");
    });

    it("throws when conversation is missing or declined", async () => {
      conversationFindOneMock.mockResolvedValueOnce(null);
      await expect(
        createMessageInConversation({
          conversationId: String(convId),
          senderId: userA,
          text: "Hi",
        }),
      ).rejects.toThrow("Conversation not found.");

      conversationFindOneMock.mockResolvedValueOnce({ status: "declined" });
      await expect(
        createMessageInConversation({
          conversationId: String(convId),
          senderId: userA,
          text: "Hi",
        }),
      ).rejects.toThrow("This message request was declined.");
    });

    it("creates attachment-only message with fallback preview and handles single participant", async () => {
      const saveMock = vi.fn().mockResolvedValue(undefined);
      const convDoc = {
        _id: convId,
        status: "active",
        participants: [userA],
        deletedFor: [],
        unreadCounts: new Map<string, number>(),
        lastReadAt: new Map<string, Date>(),
        lastMessageAt: null,
        lastMessagePreview: "",
        lastMessageSenderId: null,
        save: saveMock,
      };
      const createdAt = new Date("2026-12-26T12:00:00.000Z");
      const media = [{ url: "https://example.com/a.png", key: "k1" }];

      conversationFindOneMock.mockResolvedValueOnce(convDoc);
      messageCreateMock.mockResolvedValueOnce({
        _id: msgId,
        conversationId: convId,
        senderId: userA,
        text: "",
        media,
        createdAt,
      });

      const res = await createMessageInConversation({
        conversationId: String(convId),
        senderId: userA,
        text: "",
        media,
      });

      expect(convDoc.lastMessagePreview).toBe("Sent an attachment");
      expect(res.media).toEqual(media);
    });

    it("creates message, updates unread counts and preview, and clears deletedFor", async () => {
      const saveMock = vi.fn().mockResolvedValue(undefined);
      const unreadCounts = new Map<string, number>([[String(userB), 1]]);
      const lastReadAt = new Map<string, Date>();
      const convDoc = {
        _id: convId,
        status: "active",
        participants: [userA, userB],
        deletedFor: [userB],
        unreadCounts,
        lastReadAt,
        lastMessageAt: null,
        lastMessagePreview: "",
        lastMessageSenderId: null,
        save: saveMock,
      };
      const createdAt = new Date("2026-12-26T12:00:00.000Z");

      conversationFindOneMock.mockResolvedValueOnce(convDoc);
      messageCreateMock.mockResolvedValueOnce({
        _id: msgId,
        conversationId: convId,
        senderId: userA,
        text: "Hello!",
        media: [],
        createdAt,
      });

      const res = await createMessageInConversation({
        conversationId: String(convId),
        senderId: userA,
        text: "Hello!",
      });

      expect(res.text).toBe("Hello!");
      expect(convDoc.deletedFor).toEqual([]);
      expect(convDoc.lastMessagePreview).toBe("Hello!");
      expect(unreadCounts.get(String(userB))).toBe(2);
      expect(unreadCounts.get(String(userA))).toBe(0);
      expect(saveMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("deleteMessageForMe", () => {
    it("throws on invalid messageId or conversationId", async () => {
      await expect(
        deleteMessageForMe("bad-msg", String(convId), userA),
      ).rejects.toThrow("Invalid message identifier.");

      await expect(
        deleteMessageForMe(String(msgId), "bad-conv", userA),
      ).rejects.toThrow("Invalid message identifier.");
    });

    it("throws when message is not found", async () => {
      messageFindOneAndUpdateMock.mockResolvedValueOnce(null);

      await expect(
        deleteMessageForMe(String(msgId), String(convId), userA),
      ).rejects.toThrow("Message not found.");
    });

    it("hides message and keeps conversation when other messages remain", async () => {
      messageFindOneAndUpdateMock.mockResolvedValueOnce({ _id: msgId });
      messageCountDocumentsMock.mockResolvedValueOnce(2);

      const res = await deleteMessageForMe(
        String(msgId),
        String(convId),
        userA,
      );

      expect(res).toEqual({
        id: String(msgId),
        deletedForMe: true,
        conversationDeleted: false,
      });
      expect(conversationUpdateOneMock).not.toHaveBeenCalled();
    });

    it("hides message and soft-deletes conversation when no visible messages remain", async () => {
      messageFindOneAndUpdateMock.mockResolvedValueOnce({ _id: msgId });
      messageCountDocumentsMock.mockResolvedValueOnce(0);

      const res = await deleteMessageForMe(
        String(msgId),
        String(convId),
        userA,
      );

      expect(res).toEqual({
        id: String(msgId),
        deletedForMe: true,
        conversationDeleted: true,
      });
      expect(conversationUpdateOneMock).toHaveBeenCalledWith(
        { _id: convId, participants: userA },
        {
          $addToSet: { deletedFor: userA },
          $set: { [`unreadCounts.${String(userA)}`]: 0 },
        },
      );
    });
  });

  describe("markConversationAsRead, updateMessageRequestStatus, softDeleteMessage, deleteConversationForUser, getUnreadMessagesCount", () => {
    it("markConversationAsRead updates unreadCounts and lastReadAt", async () => {
      conversationUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });

      await markConversationAsRead(String(convId), userA);

      expect(conversationUpdateOneMock).toHaveBeenCalled();
      expect(messageUpdateManyMock).toHaveBeenCalled();
    });

    it("updateMessageRequestStatus handles missing, non-recipient, accept, and decline", async () => {
      conversationFindOneMock.mockResolvedValueOnce(null);
      await expect(
        updateMessageRequestStatus(String(convId), userA, "accept"),
      ).rejects.toThrow("Conversation not found.");

      const saveMock = vi.fn().mockResolvedValue(undefined);
      const convDoc = {
        _id: convId,
        status: "pending",
        initiatedBy: userB,
        acceptedAt: null as Date | null,
        save: saveMock,
      };

      conversationFindOneMock.mockResolvedValueOnce(convDoc);
      const accepted = await updateMessageRequestStatus(
        String(convId),
        userA,
        "accept",
      );
      expect(accepted.status).toBe("active");
      expect(convDoc.acceptedAt).toBeInstanceOf(Date);

      convDoc.status = "pending";
      conversationFindOneMock.mockResolvedValueOnce(convDoc);
      const declined = await updateMessageRequestStatus(
        String(convId),
        userA,
        "decline",
      );
      expect(declined.status).toBe("declined");

      conversationFindOneMock.mockResolvedValueOnce({
        status: "pending",
        initiatedBy: userA,
      });
      await expect(
        updateMessageRequestStatus(String(convId), userA, "accept"),
      ).rejects.toThrow("Only the recipient can respond to a pending request.");
    });

    it("softDeleteMessage throws when missing, skips preview update when not latest, and updates when latest", async () => {
      messageFindOneMock.mockResolvedValueOnce(null);
      await expect(softDeleteMessage(String(msgId), userA)).rejects.toThrow(
        "Message not found.",
      );

      const saveMock = vi.fn().mockResolvedValue(undefined);
      messageFindOneMock.mockResolvedValueOnce({
        _id: msgId,
        conversationId: convId,
        deletedAt: null,
        save: saveMock,
      });
      leanMock.mockResolvedValueOnce({
        _id: new Types.ObjectId(),
        deletedAt: null,
      });

      const nonLatestRes = await softDeleteMessage(String(msgId), userA);
      expect(nonLatestRes).toEqual({ id: String(msgId), isDeleted: true });

      messageFindOneMock.mockResolvedValueOnce({
        _id: msgId,
        conversationId: convId,
        deletedAt: null,
        save: saveMock,
      });
      leanMock.mockResolvedValueOnce({ _id: msgId, deletedAt: new Date() });

      const result = await softDeleteMessage(String(msgId), userA);

      expect(result).toEqual({ id: String(msgId), isDeleted: true });
    });

    it("deleteConversationForUser validates id, throws when missing, and soft-deletes", async () => {
      await expect(deleteConversationForUser("bad", userA)).rejects.toThrow(
        "Invalid conversation.",
      );

      conversationFindOneAndUpdateMock.mockReturnValueOnce({
        lean: vi.fn().mockResolvedValueOnce(null),
      });
      await expect(
        deleteConversationForUser(String(convId), userA),
      ).rejects.toThrow("Conversation not found.");

      conversationFindOneAndUpdateMock.mockReturnValueOnce({
        lean: vi.fn().mockResolvedValueOnce({ _id: convId }),
      });
      const res = await deleteConversationForUser(String(convId), userA);
      expect(res).toEqual({ id: String(convId), deleted: true });
    });

    it("getUnreadMessagesCount sums Map, plain object, and ignores null/missing entries", async () => {
      leanMock.mockResolvedValueOnce([
        { unreadCounts: new Map([[String(userA), 3]]) },
        { unreadCounts: { [String(userA)]: 4 } },
        { unreadCounts: null },
        { unreadCounts: {} },
      ]);

      const total = await getUnreadMessagesCount(userA);
      expect(total).toBe(7);
      expect(mongoose.isValidObjectId(String(convId))).toBe(true);
    });
  });
});
