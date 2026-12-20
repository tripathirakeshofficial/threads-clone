import { currentUser } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";

import ReplyComposer from "@/components/forms/ReplyComposer";
import ThreadCard from "@/components/threads/ThreadCard";
import {
  getThreadByPublicId,
  getThreadReplies,
} from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { buildThreadCardData } from "@/lib/utils/thread.utils";

interface ThreadDetailsProps {
  username: string;
  publicId: string;
}

export default async function ThreadDetails({
  username: usernameParam,
  publicId,
}: ThreadDetailsProps) {
  if (
    !/^[a-zA-Z0-9_]{3,30}$/.test(usernameParam) ||
    !/^[A-Za-z0-9_-]{16}$/.test(publicId)
  ) {
    notFound();
  }

  const username = usernameParam.toLowerCase();

  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);

  if (!user) {
    redirect("/onboarding");
  }

  const thread = await getThreadByPublicId(publicId, username);

  if (!thread || !thread.author) {
    notFound();
  }

  const threadId = thread._id.toString();
  const replies = await getThreadReplies(threadId);

  const [originalThread, ...replyThreads] = await buildThreadCardData(
    [thread, ...replies],
    user._id,
  );

  return (
    <section>
      <h1 className="head-text text-left">Thread</h1>

      <div className="mt-1 flex flex-col">
        <ThreadCard {...originalThread} />

        <div className="mt-6 border-b border-dark-4 pb-6">
          <ReplyComposer threadId={threadId} />
        </div>

        <div className="mt-6">
          <h2 className="text-heading3-bold text-light-1">
            Replies ({replyThreads.length})
          </h2>

          {replyThreads.length === 0 ? (
            <p className="no-result mt-6">No replies yet.</p>
          ) : (
            <div className="mt-2 flex flex-col">
              {replyThreads.map((reply) => (
                <ThreadCard key={reply.id} {...reply} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
