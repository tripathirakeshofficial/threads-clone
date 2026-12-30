import { currentUser } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";

import ConversationList from "@/components/conversations/ConversationList";
import MessageThread from "@/components/conversations/MessageThread";
import {
  getConversationByIdForUser,
  getPaginatedConversationsForUser,
  getPaginatedMessages,
} from "@/database/actions/message.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import {
  addGroupParticipantsAction,
  deleteMessageForMeAction,
  leaveConversationAction,
  respondToGroupInviteAction,
} from "@/lib/actions/message.actions";

interface ConversationPageProps {
  params: Promise<{ conversationId: string }>;
}

const ConversationPage = async ({ params }: ConversationPageProps) => {
  const { conversationId } = await params;

  const clerkUser = await currentUser();
  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);
  if (!user) {
    redirect("/onboarding");
  }

  const conversation = await getConversationByIdForUser(
    conversationId,
    user._id,
  );
  if (!conversation) {
    notFound();
  }

  const [inboxPage, requestsPage, history] = await Promise.all([
    getPaginatedConversationsForUser(user._id, "inbox", { limit: 20 }),
    getPaginatedConversationsForUser(user._id, "requests", { limit: 20 }),
    getPaginatedMessages(conversationId, user._id, { limit: 20 }),
  ]);

  return (
    <section className="h-[calc(100dvh-13rem)] w-full min-w-0 overflow-hidden rounded-xl border border-dark-4 bg-dark-2 md:h-[calc(100vh-8rem)]">
      <div className="flex h-full w-full min-w-0">
        <div className="hidden h-full min-w-0 xl:block xl:w-72 xl:shrink-0 2xl:w-80">
          <ConversationList
            inboxConversations={inboxPage.conversations}
            requestConversations={requestsPage.conversations}
            activeConversationId={conversation.id}
            initialInboxCursor={inboxPage.nextCursor}
            initialInboxHasMore={inboxPage.hasMore}
            initialRequestsCursor={requestsPage.nextCursor}
            initialRequestsHasMore={requestsPage.hasMore}
          />
        </div>

        <div className="h-full w-full min-w-0 flex-1 overflow-hidden">
          <MessageThread
            conversationId={conversation.id}
            currentUserId={String(user._id)}
            status={conversation.status}
            isRequestFromOther={conversation.isRequestFromOther}
            otherUser={conversation.otherUser}
            initialMessages={history.messages}
            initialNextCursor={history.nextCursor}
            initialHasMore={history.hasMore}
            isGroup={conversation.isGroup}
            groupTitle={conversation.groupTitle}
            participants={conversation.participants}
            pendingParticipants={conversation.pendingParticipants}
            isPendingGroupInvite={conversation.isPendingGroupInvite}
            onDeleteMessageForMe={deleteMessageForMeAction}
            onAddGroupParticipants={addGroupParticipantsAction}
            onRespondToGroupInvite={respondToGroupInviteAction}
            onLeaveConversation={leaveConversationAction}
          />
        </div>
      </div>
    </section>
  );
};

export default ConversationPage;
