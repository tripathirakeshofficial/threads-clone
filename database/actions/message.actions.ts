import mongoose, { Types } from "mongoose";

import connectToDatabase from "@/database";
import Conversation, {
  type ConversationStatus,
  type IConversation,
} from "@/database/models/conversation.model";
import Follow from "@/database/models/follow.model";
import Message, { type IMessageMedia } from "@/database/models/message.model";
import User from "@/database/models/user.model";

export interface MessageCursor {
  createdAt: string;
  id: string;
}

export interface ConversationCursor {
  lastMessageAt: string;
  id: string;
}

interface PopulatedParticipant {
  _id: Types.ObjectId;
  name: string;
  username: string;
  image?: string;
  isPrivate?: boolean;
}

type PopulatedConversation = Omit<IConversation, "participants"> & {
  participants: PopulatedParticipant[];
};

const PARTICIPANT_SELECT = "name username image isPrivate";

const buildDirectKey = (userAId: string, userBId: string) =>
  [userAId, userBId].sort().join("_");

const toObjectId = (id: string | Types.ObjectId) =>
  id instanceof Types.ObjectId ? id : new Types.ObjectId(id);

/**
 * Determine whether a DM between `senderId` and `recipientId` should be
 * direct ("active") or a message request ("pending").
 * Rules:
 * - If recipient is private -> "pending"
 * - If recipient is public AND either user actively follows the other -> "active"
 * - Otherwise -> "pending"
 */
export const resolveInitialConversationStatus = async (
  senderId: string | Types.ObjectId,
  recipientId: string | Types.ObjectId,
): Promise<ConversationStatus> => {
  await connectToDatabase();

  const recipient = await User.findById(recipientId)
    .select("isPrivate")
    .lean<{ _id: Types.ObjectId; isPrivate?: boolean } | null>();

  if (!recipient) {
    throw new Error("Recipient not found.");
  }

  if (recipient.isPrivate) {
    return "pending";
  }

  const [recipientFollowsSender, senderFollowsRecipient] = await Promise.all([
    Follow.exists({
      follower: recipientId,
      following: senderId,
      status: "active",
    }),
    Follow.exists({
      follower: senderId,
      following: recipientId,
      status: "active",
    }),
  ]);

  return recipientFollowsSender || senderFollowsRecipient
    ? "active"
    : "pending";
};

export const getOrCreateDirectConversation = async (
  currentUserId: string | Types.ObjectId,
  targetUserId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  const currentId = String(currentUserId);
  const targetId = String(targetUserId);

  if (currentId === targetId) {
    throw new Error("You cannot start a conversation with yourself.");
  }

  const directKey = buildDirectKey(currentId, targetId);

  const existing = await Conversation.findOne({ directKey });

  if (existing) {
    const currentObjId = toObjectId(currentId);
    const wasDeletedForCurrentUser = Array.isArray(existing.deletedFor)
      ? existing.deletedFor.some((id) => String(id) === currentId)
      : false;
    let mutated = false;

    if (wasDeletedForCurrentUser) {
      const nextStatus = await resolveInitialConversationStatus(
        currentId,
        targetId,
      );

      existing.deletedFor = existing.deletedFor.filter(
        (id) => String(id) !== currentId,
      );
      existing.status = nextStatus;
      existing.initiatedBy = currentObjId;
      existing.acceptedAt = nextStatus === "active" ? new Date() : null;
      existing.unreadCounts.set(currentId, 0);
      mutated = true;
    } else if (existing.status === "pending") {
      const nextStatus = await resolveInitialConversationStatus(
        currentId,
        targetId,
      );

      if (nextStatus === "active") {
        existing.status = "active";
        existing.acceptedAt = new Date();
        mutated = true;
      }
    }

    if (mutated) {
      await existing.save();
    }

    return Conversation.findById(existing._id)
      .populate("participants", PARTICIPANT_SELECT)
      .lean<PopulatedConversation | null>();
  }

  const status = await resolveInitialConversationStatus(currentId, targetId);
  const now = new Date();

  const created = await Conversation.create({
    type: "direct",
    participants: [toObjectId(currentId), toObjectId(targetId)],
    directKey,
    status,
    initiatedBy: toObjectId(currentId),
    acceptedAt: status === "active" ? now : null,
    lastMessageAt: null,
    lastMessagePreview: "",
    lastMessageSenderId: null,
    unreadCounts: new Map<string, number>(),
    lastReadAt: new Map<string, Date>([[currentId, now]]),
    deletedFor: [],
  });

  return Conversation.findById(created._id)
    .populate("participants", PARTICIPANT_SELECT)
    .lean<PopulatedConversation | null>();
};

export const getConversationsForUser = async (
  userId: string | Types.ObjectId,
  bucket: "inbox" | "requests" = "inbox",
) => {
  await connectToDatabase();

  const userObjId = toObjectId(userId);
  const userIdStr = String(userId);

  const baseQuery: Record<string, unknown> = {
    participants: userObjId,
    deletedFor: { $ne: userObjId },
    lastMessageAt: { $ne: null },
  };

  if (bucket === "requests") {
    baseQuery.status = "pending";
    baseQuery.initiatedBy = { $ne: userObjId };
  } else {
    baseQuery.$or = [
      { status: "active" },
      { status: "pending", initiatedBy: userObjId },
    ];
  }

  const docs = await Conversation.find(baseQuery)
    .sort({ lastMessageAt: -1, _id: -1 })
    .populate("participants", PARTICIPANT_SELECT)
    .lean<PopulatedConversation[]>();

  return docs.map((conv) => {
    const otherUser = conv.participants.find(
      (p) => String(p._id) !== userIdStr,
    );

    const unreadCountsObj =
      conv.unreadCounts instanceof Map
        ? Object.fromEntries(conv.unreadCounts)
        : ((conv.unreadCounts as unknown as Record<string, number>) ?? {});

    return {
      id: String(conv._id),
      status: conv.status,
      initiatedBy: String(conv.initiatedBy),
      isRequestFromOther:
        conv.status === "pending" && String(conv.initiatedBy) !== userIdStr,
      lastMessageAt: conv.lastMessageAt
        ? conv.lastMessageAt.toISOString()
        : null,
      lastMessagePreview: conv.lastMessagePreview || "",
      lastMessageSenderId: conv.lastMessageSenderId
        ? String(conv.lastMessageSenderId)
        : null,
      unreadCount: unreadCountsObj[userIdStr] ?? 0,
      otherUser: otherUser
        ? {
            id: String(otherUser._id),
            name: otherUser.name,
            username: otherUser.username,
            image: otherUser.image || "",
            isPrivate: Boolean(otherUser.isPrivate),
          }
        : null,
    };
  });
};

export const getPaginatedConversationsForUser = async (
  userId: string | Types.ObjectId,
  bucket: "inbox" | "requests" = "inbox",
  options?: { limit?: number; cursor?: ConversationCursor | null },
) => {
  await connectToDatabase();

  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50);
  const cursor = options?.cursor ?? null;

  const userObjId = toObjectId(userId);
  const userIdStr = String(userId);

  const andConditions: Record<string, unknown>[] = [
    {
      participants: userObjId,
      deletedFor: { $ne: userObjId },
      lastMessageAt: { $ne: null },
    },
  ];

  if (bucket === "requests") {
    andConditions.push({
      status: "pending",
      initiatedBy: { $ne: userObjId },
    });
  } else {
    andConditions.push({
      $or: [
        { status: "active" },
        { status: "pending", initiatedBy: userObjId },
      ],
    });
  }

  if (cursor?.lastMessageAt && cursor?.id) {
    const cursorDate = new Date(cursor.lastMessageAt);
    const cursorId = toObjectId(cursor.id);
    andConditions.push({
      $or: [
        { lastMessageAt: { $lt: cursorDate } },
        { lastMessageAt: cursorDate, _id: { $lt: cursorId } },
      ],
    });
  }

  const docs = await Conversation.find({ $and: andConditions })
    .sort({ lastMessageAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate("participants", PARTICIPANT_SELECT)
    .lean<PopulatedConversation[]>();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;

  const conversations = pageDocs.map((conv) => {
    const otherUser = conv.participants.find(
      (p) => String(p._id) !== userIdStr,
    );

    const unreadCountsObj =
      conv.unreadCounts instanceof Map
        ? Object.fromEntries(conv.unreadCounts)
        : ((conv.unreadCounts as unknown as Record<string, number>) ?? {});

    return {
      id: String(conv._id),
      status: conv.status,
      initiatedBy: String(conv.initiatedBy),
      isRequestFromOther:
        conv.status === "pending" && String(conv.initiatedBy) !== userIdStr,
      lastMessageAt: conv.lastMessageAt
        ? conv.lastMessageAt.toISOString()
        : null,
      lastMessagePreview: conv.lastMessagePreview || "",
      lastMessageSenderId: conv.lastMessageSenderId
        ? String(conv.lastMessageSenderId)
        : null,
      unreadCount: unreadCountsObj[userIdStr] ?? 0,
      otherUser: otherUser
        ? {
            id: String(otherUser._id),
            name: otherUser.name,
            username: otherUser.username,
            image: otherUser.image || "",
            isPrivate: Boolean(otherUser.isPrivate),
          }
        : null,
    };
  });

  const lastDoc = pageDocs[pageDocs.length - 1];
  const nextCursor: ConversationCursor | null =
    hasMore && lastDoc?.lastMessageAt
      ? {
          lastMessageAt: lastDoc.lastMessageAt.toISOString(),
          id: String(lastDoc._id),
        }
      : null;

  return {
    conversations,
    nextCursor,
    hasMore,
  };
};

export const getConversationByIdForUser = async (
  conversationId: string,
  userId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  if (!mongoose.isValidObjectId(conversationId)) {
    return null;
  }

  const userObjId = toObjectId(userId);
  const userIdStr = String(userId);

  const conv = await Conversation.findOne({
    _id: conversationId,
    participants: userObjId,
    deletedFor: { $ne: userObjId },
  })
    .populate("participants", PARTICIPANT_SELECT)
    .lean<PopulatedConversation | null>();

  if (!conv) return null;

  const otherUser = conv.participants.find((p) => String(p._id) !== userIdStr);

  return {
    id: String(conv._id),
    status: conv.status,
    initiatedBy: String(conv.initiatedBy),
    isRequestFromOther:
      conv.status === "pending" && String(conv.initiatedBy) !== userIdStr,
    lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
    otherUser: otherUser
      ? {
          id: String(otherUser._id),
          name: otherUser.name,
          username: otherUser.username,
          image: otherUser.image || "",
          isPrivate: Boolean(otherUser.isPrivate),
        }
      : null,
  };
};

export const getPaginatedMessages = async (
  conversationId: string,
  userId: string | Types.ObjectId,
  options?: { cursor?: MessageCursor | null; limit?: number },
) => {
  await connectToDatabase();

  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50);

  const hasAccess = await Conversation.exists({
    _id: conversationId,
    participants: toObjectId(userId),
  });

  if (!hasAccess) {
    throw new Error("Conversation not found.");
  }

  const filter: Record<string, unknown> = {
    conversationId: toObjectId(conversationId),
  };

  if (options?.cursor) {
    const cursorDate = new Date(options.cursor.createdAt);
    const cursorId = new Types.ObjectId(options.cursor.id);

    filter.$or = [
      { createdAt: { $lt: cursorDate } },
      { createdAt: cursorDate, _id: { $lt: cursorId } },
    ];
  }

  const rows = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const oldest = pageRows[pageRows.length - 1];

  const nextCursor: MessageCursor | null =
    hasMore && oldest
      ? {
          createdAt: oldest.createdAt.toISOString(),
          id: String(oldest._id),
        }
      : null;

  const messages = pageRows.reverse().map((msg) => ({
    id: String(msg._id),
    conversationId: String(msg.conversationId),
    senderId: String(msg.senderId),
    text: msg.deletedAt ? "" : msg.text,
    media: msg.deletedAt ? [] : (msg.media ?? []),
    isDeleted: Boolean(msg.deletedAt),
    createdAt: msg.createdAt.toISOString(),
  }));

  return {
    messages,
    nextCursor,
    hasMore,
  };
};

export const createMessageInConversation = async (params: {
  conversationId: string;
  senderId: string | Types.ObjectId;
  text: string;
  media?: IMessageMedia[];
}) => {
  await connectToDatabase();

  const senderIdStr = String(params.senderId);
  const trimmedText = params.text.trim();
  const media = params.media ?? [];

  if (!trimmedText && media.length === 0) {
    throw new Error("Message cannot be empty.");
  }

  const conversation = await Conversation.findOne({
    _id: params.conversationId,
    participants: toObjectId(params.senderId),
  });

  if (!conversation) {
    throw new Error("Conversation not found.");
  }

  if (conversation.status === "declined") {
    throw new Error("This message request was declined.");
  }

  const recipientId = conversation.participants.find(
    (p) => String(p) !== senderIdStr,
  );

  const created = await Message.create({
    conversationId: conversation._id,
    senderId: toObjectId(params.senderId),
    text: trimmedText,
    media,
  });

  const preview = trimmedText
    ? trimmedText.slice(0, 120)
    : media.length > 0
      ? "Sent an attachment"
      : "";

  const now = created.createdAt ?? new Date();
  conversation.lastMessageAt = now;
  conversation.lastMessagePreview = preview;
  conversation.lastMessageSenderId = toObjectId(params.senderId);
  conversation.deletedFor = [];

  if (recipientId) {
    const recipientKey = String(recipientId);
    const currentUnread = conversation.unreadCounts.get(recipientKey) ?? 0;
    conversation.unreadCounts.set(recipientKey, currentUnread + 1);
  }

  conversation.lastReadAt.set(senderIdStr, now);
  conversation.unreadCounts.set(senderIdStr, 0);

  await conversation.save();

  return {
    id: String(created._id),
    conversationId: String(created.conversationId),
    senderId: senderIdStr,
    text: created.text,
    media: created.media ?? [],
    isDeleted: false,
    createdAt: created.createdAt.toISOString(),
  };
};

export const markConversationAsRead = async (
  conversationId: string,
  userId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  const userIdStr = String(userId);
  const now = new Date();

  await Conversation.updateOne(
    {
      _id: conversationId,
      participants: toObjectId(userId),
    },
    {
      $set: {
        [`unreadCounts.${userIdStr}`]: 0,
        [`lastReadAt.${userIdStr}`]: now,
      },
    },
  );
};

export const updateMessageRequestStatus = async (
  conversationId: string,
  userId: string | Types.ObjectId,
  decision: "accept" | "decline",
) => {
  await connectToDatabase();

  const userObjId = toObjectId(userId);
  const conversation = await Conversation.findOne({
    _id: conversationId,
    participants: userObjId,
  });

  if (!conversation) {
    throw new Error("Conversation not found.");
  }

  if (
    conversation.status !== "pending" ||
    String(conversation.initiatedBy) === String(userId)
  ) {
    throw new Error("Only the recipient can respond to a pending request.");
  }

  if (decision === "accept") {
    conversation.status = "active";
    conversation.acceptedAt = new Date();
  } else {
    conversation.status = "declined";
  }

  await conversation.save();

  return {
    id: String(conversation._id),
    status: conversation.status,
  };
};

export const softDeleteMessage = async (
  messageId: string,
  userId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  const message = await Message.findOne({
    _id: messageId,
    senderId: toObjectId(userId),
  });

  if (!message) {
    throw new Error("Message not found.");
  }

  message.deletedAt = new Date();
  await message.save();

  const latestMessage = await Message.findOne({
    conversationId: message.conversationId,
  })
    .sort({ createdAt: -1, _id: -1 })
    .select("_id deletedAt")
    .lean<{ _id: Types.ObjectId; deletedAt?: Date | null } | null>();

  if (latestMessage && String(latestMessage._id) === String(message._id)) {
    await Conversation.updateOne(
      { _id: message.conversationId },
      { $set: { lastMessagePreview: "This message was unsent" } },
    );
  }

  return { id: String(message._id), isDeleted: true };
};

export const deleteConversationForUser = async (
  conversationId: string,
  userId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  if (!mongoose.isValidObjectId(conversationId)) {
    throw new Error("Invalid conversation.");
  }

  const userObjId = toObjectId(userId);
  const userIdStr = String(userId);

  const updated = await Conversation.findOneAndUpdate(
    {
      _id: conversationId,
      participants: userObjId,
    },
    {
      $addToSet: { deletedFor: userObjId },
      $set: { [`unreadCounts.${userIdStr}`]: 0 },
    },
    { new: true },
  ).lean();

  if (!updated) {
    throw new Error("Conversation not found.");
  }

  return { id: String(updated._id), deleted: true };
};

export const getUnreadMessagesCount = async (
  userId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  const userObjId = toObjectId(userId);
  const userIdStr = String(userId);

  const conversations = await Conversation.find({
    participants: userObjId,
    deletedFor: { $ne: userObjId },
    status: { $in: ["active", "pending"] },
    [`unreadCounts.${userIdStr}`]: { $gt: 0 },
  })
    .select("unreadCounts")
    .lean();

  let total = 0;
  for (const conv of conversations) {
    const mapOrObj = conv.unreadCounts as unknown as
      | Map<string, number>
      | Record<string, number>;
    if (mapOrObj instanceof Map) {
      total += mapOrObj.get(userIdStr) ?? 0;
    } else if (mapOrObj && typeof mapOrObj === "object") {
      total += mapOrObj[userIdStr] ?? 0;
    }
  }

  return total;
};
