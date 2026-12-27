"use server";

import { currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import {
  type ConversationCursor,
  createMessageInConversation,
  deleteConversationForUser,
  getOrCreateDirectConversation,
  getPaginatedConversationsForUser,
  getPaginatedMessages,
  markConversationAsRead,
  type MessageCursor,
  softDeleteMessage,
  updateMessageRequestStatus,
} from "@/database/actions/message.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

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
