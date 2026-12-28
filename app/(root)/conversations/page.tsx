import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import ConversationList from "@/components/conversations/ConversationList";
import { getPaginatedConversationsForUser } from "@/database/actions/message.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

const ConversationsPage = async () => {
  const clerkUser = await currentUser();
  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);
  if (!user) {
    redirect("/onboarding");
  }

  const [inboxPage, requestsPage] = await Promise.all([
    getPaginatedConversationsForUser(user._id, "inbox", { limit: 20 }),
    getPaginatedConversationsForUser(user._id, "requests", { limit: 20 }),
  ]);

  return (
    <section className="h-[calc(100dvh-13rem)] w-full min-w-0 overflow-hidden rounded-xl border border-dark-4 bg-dark-2 md:h-[calc(100vh-8rem)]">
      <div className="flex h-full w-full min-w-0">
        <div className="h-full w-full min-w-0 xl:w-72 xl:shrink-0 2xl:w-80">
          <ConversationList
            inboxConversations={inboxPage.conversations}
            requestConversations={requestsPage.conversations}
            initialInboxCursor={inboxPage.nextCursor}
            initialInboxHasMore={inboxPage.hasMore}
            initialRequestsCursor={requestsPage.nextCursor}
            initialRequestsHasMore={requestsPage.hasMore}
          />
        </div>

        <div className="hidden h-full min-w-0 flex-1 flex-col items-center justify-center bg-dark-1 p-8 text-center xl:flex">
          <p className="text-base-semibold text-light-1">Your conversations</p>
          <p className="mt-1 max-w-sm text-small-regular text-gray-500">
            Select a conversation from the inbox or requests tab, or open a
            user&apos;s profile to start a new chat.
          </p>
        </div>
      </div>
    </section>
  );
};

export default ConversationsPage;
