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

type PopulatedConversation = Omit<
  IConversation,
  "participants" | "pendingParticipants"
> & {
  participants: PopulatedParticipant[];
  pendingParticipants?: PopulatedParticipant[];
};

const PARTICIPANT_SELECT = "name username image isPrivate";

const buildDirectKey = (userAId: string, userBId: string) =>
  [userAId, userBId].sort().join("_");

const toObjectId = (id: string | Types.ObjectId) =>
  id instanceof Types.ObjectId ? id : new Types.ObjectId(id);

const mapParticipant = (p: PopulatedParticipant) => ({
  id: String(p._id),
  name: p.name,
  username: p.username,
  image: p.image || "",
  isPrivate: Boolean(p.isPrivate),
});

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
    isGroup: false,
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

    const isGroup = Boolean(
      conv.isGroup || conv.type === "group" || conv.participants.length > 2,
    );

    return {
      id: String(conv._id),
      isGroup,
      groupTitle: conv.title ?? null,
      memberCount: conv.participants.length,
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
      otherUser: otherUser ? mapParticipant(otherUser) : null,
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

    const isGroup = Boolean(
      conv.isGroup || conv.type === "group" || conv.participants.length > 2,
    );

    return {
      id: String(conv._id),
      isGroup,
      groupTitle: conv.title ?? null,
      memberCount: conv.participants.length,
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
      otherUser: otherUser ? mapParticipant(otherUser) : null,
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
    $or: [{ participants: userObjId }, { pendingParticipants: userObjId }],
    deletedFor: { $ne: userObjId },
  })
    .populate("participants", PARTICIPANT_SELECT)
    .populate("pendingParticipants", PARTICIPANT_SELECT)
    .lean<PopulatedConversation | null>();

  if (!conv) return null;

  const otherUser = conv.participants.find((p) => String(p._id) !== userIdStr);
  const pendingList = conv.pendingParticipants ?? [];
  const isPendingGroupInvite = pendingList.some(
    (p) => String(p._id) === userIdStr,
  );
  const isGroup = Boolean(
    conv.isGroup || conv.type === "group" || conv.participants.length > 2,
  );

  return {
    id: String(conv._id),
    isGroup,
    groupTitle: conv.title ?? null,
    participants: conv.participants.map(mapParticipant),
    pendingParticipants: pendingList.map(mapParticipant),
    isPendingGroupInvite,
    status: conv.status,
    initiatedBy: String(conv.initiatedBy),
    isRequestFromOther:
      conv.status === "pending" && String(conv.initiatedBy) !== userIdStr,
    lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
    otherUser: otherUser ? mapParticipant(otherUser) : null,
  };
};

export const getPaginatedMessages = async (
  conversationId: string,
  userId: string | Types.ObjectId,
  options?: { cursor?: MessageCursor | null; limit?: number },
) => {
  await connectToDatabase();

  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50);
  const userObjId = toObjectId(userId);

  const hasAccess = await Conversation.exists({
    _id: conversationId,
    $or: [{ participants: userObjId }, { pendingParticipants: userObjId }],
  });

  if (!hasAccess) {
    throw new Error("Conversation not found.");
  }

  const filter: Record<string, unknown> = {
    conversationId: toObjectId(conversationId),
    deletedFor: { $ne: userObjId },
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
    deliveredTo: Array.isArray(msg.deliveredTo)
      ? msg.deliveredTo.map((id) => String(id))
      : [],
    readBy: Array.isArray(msg.readBy) ? msg.readBy.map((id) => String(id)) : [],
    deletedFor: Array.isArray(msg.deletedFor)
      ? msg.deletedFor.map((id) => String(id))
      : [],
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

  const senderObjId = toObjectId(params.senderId);
  const senderIdStr = String(params.senderId);
  const trimmedText = params.text.trim();
  const media = params.media ?? [];

  if (!trimmedText && media.length === 0) {
    throw new Error("Message cannot be empty.");
  }

  const conversation = await Conversation.findOne({
    _id: params.conversationId,
    participants: senderObjId,
  });

  if (!conversation) {
    throw new Error("Conversation not found.");
  }

  if (conversation.status === "declined") {
    throw new Error("This message request was declined.");
  }

  const otherParticipantIds = conversation.participants.filter(
    (p) => String(p) !== senderIdStr,
  );

  await Message.updateMany(
    {
      conversationId: conversation._id,
      senderId: { $ne: senderObjId },
    },
    {
      $addToSet: {
        deliveredTo: senderObjId,
        readBy: senderObjId,
      },
    },
  );

  const created = await Message.create({
    conversationId: conversation._id,
    senderId: senderObjId,
    text: trimmedText,
    media,
    deliveredTo: [],
    readBy: [],
    deletedFor: [],
  });

  const preview = trimmedText
    ? trimmedText.slice(0, 120)
    : media.length > 0
      ? "Sent an attachment"
      : "";

  const now = created.createdAt ?? new Date();
  conversation.lastMessageAt = now;
  conversation.lastMessagePreview = preview;
  conversation.lastMessageSenderId = senderObjId;
  conversation.deletedFor = [];

  for (const participantId of otherParticipantIds) {
    const key = String(participantId);
    const currentUnread = conversation.unreadCounts.get(key) ?? 0;
    conversation.unreadCounts.set(key, currentUnread + 1);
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
    deliveredTo: [],
    readBy: [],
    deletedFor: [],
    createdAt: created.createdAt.toISOString(),
  };
};

export const markConversationAsRead = async (
  conversationId: string,
  userId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  const userObjId = toObjectId(userId);
  const userIdStr = String(userId);
  const now = new Date();

  await Promise.all([
    Conversation.updateOne(
      {
        _id: conversationId,
        participants: userObjId,
      },
      {
        $set: {
          [`unreadCounts.${userIdStr}`]: 0,
          [`lastReadAt.${userIdStr}`]: now,
        },
      },
    ),
    Message.updateMany(
      {
        conversationId: toObjectId(conversationId),
        senderId: { $ne: userObjId },
      },
      {
        $addToSet: {
          deliveredTo: userObjId,
          readBy: userObjId,
        },
      },
    ),
  ]);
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

const cleanupConversationIfEmptyForUser = async (
  conversationId: Types.ObjectId,
  userObjId: Types.ObjectId,
) => {
  const remainingCount = await Message.countDocuments({
    conversationId,
    deletedFor: { $ne: userObjId },
  });

  if (remainingCount > 0) {
    return false;
  }

  const userIdStr = String(userObjId);
  await Conversation.updateOne(
    { _id: conversationId, participants: userObjId },
    {
      $addToSet: { deletedFor: userObjId },
      $set: { [`unreadCounts.${userIdStr}`]: 0 },
    },
  );

  return true;
};

export const deleteMessageForMe = async (
  messageId: string,
  conversationId: string,
  userId: string | Types.ObjectId,
) => {
  await connectToDatabase();

  if (
    !mongoose.isValidObjectId(messageId) ||
    !mongoose.isValidObjectId(conversationId)
  ) {
    throw new Error("Invalid message identifier.");
  }

  const userObjId = toObjectId(userId);
  const convObjId = toObjectId(conversationId);

  const updated = await Message.findOneAndUpdate(
    { _id: toObjectId(messageId), conversationId: convObjId },
    { $addToSet: { deletedFor: userObjId } },
    { new: true },
  );

  if (!updated) {
    throw new Error("Message not found.");
  }

  const conversationDeleted = await cleanupConversationIfEmptyForUser(
    convObjId,
    userObjId,
  );

  return {
    id: String(updated._id),
    deletedForMe: true,
    conversationDeleted,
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
