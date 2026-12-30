"use server";

import { currentUser } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";

import { getFollowingList } from "@/database/actions/follow.actions";
import {
  type ConversationCursor,
  createMessageInConversation,
  deleteConversationForUser,
  deleteMessageForMe,
  getOrCreateDirectConversation,
  getPaginatedConversationsForUser,
  getPaginatedMessages,
  markConversationAsRead,
  type MessageCursor,
  softDeleteMessage,
  updateMessageRequestStatus,
} from "@/database/actions/message.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import connectToDatabase from "@/database/index";
import Conversation from "@/database/models/conversation.model";
import Message from "@/database/models/message.model";
import User from "@/database/models/user.model";

const resolveCurrentDbUser = async () => {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;
  return getUserByClerkId(clerkUser.id);
};

export const startDirectConversationAction = async (targetUserId: string) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in to send messages." };
    }

    const conversation = await getOrCreateDirectConversation(
      user._id,
      targetUserId,
    );

    if (!conversation) {
      return { success: false, message: "Unable to open conversation." };
    }

    revalidatePath("/conversations");
    return {
      success: true,
      conversationId: String(conversation._id),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to start conversation.",
    };
  }
};

export const sendMessageAction = async (
  conversationId: string,
  text: string,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in to send messages." };
    }

    const message = await createMessageInConversation({
      conversationId,
      senderId: user._id,
      text,
    });

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true, message };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to send message.",
    };
  }
};

export const fetchMoreConversationsAction = async (
  bucket: "inbox" | "requests",
  cursor: ConversationCursor,
  limit = 20,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return {
        success: false,
        conversations: [],
        nextCursor: null,
        hasMore: false,
      };
    }

    const result = await getPaginatedConversationsForUser(user._id, bucket, {
      cursor,
      limit,
    });

    return {
      success: true,
      ...result,
    };
  } catch {
    return {
      success: false,
      conversations: [],
      nextCursor: null,
      hasMore: false,
    };
  }
};

export const fetchMoreMessagesAction = async (
  conversationId: string,
  cursor: MessageCursor,
  limit = 20,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return {
        success: false,
        messages: [],
        nextCursor: null,
        hasMore: false,
      };
    }

    const result = await getPaginatedMessages(conversationId, user._id, {
      cursor,
      limit,
    });

    return {
      success: true,
      ...result,
    };
  } catch {
    return {
      success: false,
      messages: [],
      nextCursor: null,
      hasMore: false,
    };
  }
};

export const markConversationReadAction = async (conversationId: string) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) return { success: false };

    await markConversationAsRead(conversationId, user._id);

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true };
  } catch {
    return { success: false };
  }
};

export const markConversationDeliveredAction = async (
  conversationId: string,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) return { success: false };

    if (
      !mongoose.Types.ObjectId.isValid(conversationId) ||
      !mongoose.Types.ObjectId.isValid(String(user._id))
    ) {
      return { success: false };
    }

    await connectToDatabase();
    await Message.updateMany(
      {
        conversationId: new mongoose.Types.ObjectId(conversationId),
        senderId: { $ne: new mongoose.Types.ObjectId(String(user._id)) },
      },
      {
        $addToSet: {
          deliveredTo: new mongoose.Types.ObjectId(String(user._id)),
        },
      },
    );

    return { success: true };
  } catch {
    return { success: false };
  }
};

export const respondToMessageRequestAction = async (
  conversationId: string,
  decision: "accept" | "decline",
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    const result = await updateMessageRequestStatus(
      conversationId,
      user._id,
      decision,
    );

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true, ...result };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Unable to update request.",
    };
  }
};

export const deleteMessageForMeAction = async (
  messageId: string,
  conversationId: string,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    const result = await deleteMessageForMe(
      messageId,
      conversationId,
      user._id,
    );

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return {
      success: true,
      conversationDeleted: result.conversationDeleted,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Unable to delete message.",
    };
  }
};

export const unsendMessageAction = async (
  messageId: string,
  conversationId: string,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    const result = await softDeleteMessage(messageId, user._id);
    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true, ...result };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Unable to unsend message.",
    };
  }
};

export const addGroupParticipantsAction = async (
  conversationId: string,
  userIds: string[],
  groupTitle?: string | null,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return { success: false, message: "Invalid conversation." };
    }

    await connectToDatabase();
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return { success: false, message: "Conversation not found." };
    }

    const currentIdStr = String(user._id);
    const currentObjId = new mongoose.Types.ObjectId(currentIdStr);
    const isMember = conversation.participants.some(
      (id) => String(id) === currentIdStr,
    );
    if (!isMember) {
      return { success: false, message: "Not a member of this chat." };
    }

    const following = await getFollowingList(currentIdStr);
    const allowedFollowingIds = new Set(following.map((u) => String(u._id)));

    const validIds = Array.from(
      new Set(
        userIds.filter(
          (id) =>
            mongoose.Types.ObjectId.isValid(id) && allowedFollowingIds.has(id),
        ),
      ),
    );

    if (validIds.length === 0) {
      return {
        success: false,
        message: "You can only add accounts you follow.",
      };
    }

    const targetUsers = await User.find({ _id: { $in: validIds } })
      .select("_id isPrivate")
      .lean<Array<{ _id: mongoose.Types.ObjectId; isPrivate?: boolean }>>();

    const nextParticipants = new Map<string, mongoose.Types.ObjectId>(
      conversation.participants.map((id) => [
        String(id),
        new mongoose.Types.ObjectId(String(id)),
      ]),
    );
    const nextPending = new Map<string, mongoose.Types.ObjectId>(
      (conversation.pendingParticipants ?? []).map((id) => [
        String(id),
        new mongoose.Types.ObjectId(String(id)),
      ]),
    );
    const nextAdmins = new Map<string, mongoose.Types.ObjectId>(
      (conversation.adminIds ?? []).map((id) => [
        String(id),
        new mongoose.Types.ObjectId(String(id)),
      ]),
    );

    const addedPublicIds: string[] = [];
    const pendingPrivateIds: string[] = [];

    for (const target of targetUsers) {
      const targetStr = String(target._id);
      if (nextParticipants.has(targetStr)) continue;

      if (target.isPrivate) {
        nextPending.set(targetStr, target._id);
        pendingPrivateIds.push(targetStr);
      } else {
        nextParticipants.set(targetStr, target._id);
        addedPublicIds.push(targetStr);
      }
    }

    nextAdmins.set(currentIdStr, currentObjId);

    const trimmedTitle =
      typeof groupTitle === "string" ? groupTitle.trim().slice(0, 100) : "";
    const nextTitle =
      trimmedTitle.length > 0 ? trimmedTitle : (conversation.title ?? null);

    await Conversation.updateOne(
      { _id: conversation._id },
      {
        $set: {
          type: "group",
          isGroup: true,
          title: nextTitle,
          status: "active",
          participants: Array.from(nextParticipants.values()),
          pendingParticipants: Array.from(nextPending.values()),
          adminIds: Array.from(nextAdmins.values()),
        },
        $unset: {
          directKey: "",
        },
      },
    );

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return {
      success: true,
      addedPublicIds,
      pendingPrivateIds,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Unable to add participants.",
    };
  }
};

export const updateGroupTitleAction = async (
  conversationId: string,
  title: string,
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return { success: false, message: "Invalid conversation." };
    }

    await connectToDatabase();
    const currentIdStr = String(user._id);
    const currentObjId = new mongoose.Types.ObjectId(currentIdStr);
    const cleanTitle = title.trim().slice(0, 100) || null;

    const updated = await Conversation.findOneAndUpdate(
      { _id: conversationId, participants: currentObjId },
      {
        $set: {
          type: "group",
          isGroup: true,
          title: cleanTitle,
        },
        $unset: {
          directKey: "",
        },
      },
      { new: true },
    );

    if (!updated) {
      return { success: false, message: "Conversation not found." };
    }

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true, title: cleanTitle };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to update group title.",
    };
  }
};

export const respondToGroupInviteAction = async (
  conversationId: string,
  decision: "approve" | "decline",
) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return { success: false, message: "Invalid conversation." };
    }

    await connectToDatabase();
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return { success: false, message: "Conversation not found." };
    }

    const userIdStr = String(user._id);
    const userObjectId = new mongoose.Types.ObjectId(userIdStr);

    conversation.pendingParticipants = conversation.pendingParticipants.filter(
      (id) => String(id) !== userIdStr,
    );

    if (decision === "approve") {
      if (!conversation.participants.some((id) => String(id) === userIdStr)) {
        conversation.participants.push(userObjectId);
      }
      conversation.type = "group";
      conversation.isGroup = true;
    }

    await conversation.save();

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to respond to group invite.",
    };
  }
};

export const leaveConversationAction = async (conversationId: string) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return { success: false, message: "Invalid conversation." };
    }

    await connectToDatabase();
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return { success: false, message: "Conversation not found." };
    }

    const userIdStr = String(user._id);
    conversation.participants = conversation.participants.filter(
      (id) => String(id) !== userIdStr,
    );
    conversation.adminIds = conversation.adminIds.filter(
      (id) => String(id) !== userIdStr,
    );
    conversation.pendingParticipants = conversation.pendingParticipants.filter(
      (id) => String(id) !== userIdStr,
    );

    if (conversation.participants.length === 0) {
      conversation.status = "declined";
    }

    await conversation.save();

    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to leave conversation.",
    };
  }
};

export const deleteConversationAction = async (conversationId: string) => {
  try {
    const user = await resolveCurrentDbUser();
    if (!user) {
      return { success: false, message: "Please sign in." };
    }

    const result = await deleteConversationForUser(conversationId, user._id);
    revalidatePath("/conversations");
    revalidatePath(`/conversations/${conversationId}`);
    return { success: true, ...result };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to delete conversation.",
    };
  }
};
