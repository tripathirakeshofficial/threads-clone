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
    <section className="custom-scrollbar h-[calc(100vh-8rem)] w-full min-w-0 overflow-x-auto overflow-y-hidden rounded-xl border border-dark-4 bg-dark-2">
      <div className="flex h-full min-w-[780px] 2xl:min-w-0">
        <ConversationList
          inboxConversations={inboxPage.conversations}
          requestConversations={requestsPage.conversations}
          activeConversationId={conversation.id}
          initialInboxCursor={inboxPage.nextCursor}
          initialInboxHasMore={inboxPage.hasMore}
          initialRequestsCursor={requestsPage.nextCursor}
          initialRequestsHasMore={requestsPage.hasMore}
        />

        <div className="h-full min-w-[480px] flex-1 overflow-hidden 2xl:min-w-0">
          <MessageThread
            conversationId={conversation.id}
            currentUserId={String(user._id)}
            status={conversation.status}
            isRequestFromOther={conversation.isRequestFromOther}
            otherUser={conversation.otherUser}
            initialMessages={history.messages}
            initialNextCursor={history.nextCursor}
            initialHasMore={history.hasMore}
          />
        </div>
      </div>
    </section>
  );
};

export default ConversationPage;
