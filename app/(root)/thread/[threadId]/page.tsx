import { currentUser } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";

import ReplyComposer from "@/components/forms/ReplyComposer";
import ThreadCard from "@/components/threads/ThreadCard";
import {
  getThreadById,
  getThreadReplies,
} from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

interface ThreadPageProps {
  params: Promise<{ threadId: string }>;
}

export default async function ThreadPage({ params }: ThreadPageProps) {
  const { threadId } = await params;

  // Reject malformed MongoDB IDs before querying the database.
  if (!/^[a-f\d]{24}$/i.test(threadId)) {
    notFound();
  }

  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);

  if (!user) {
    redirect("/onboarding");
  }

  const thread = await getThreadById(threadId);

  if (!thread || !thread.author) {
    notFound();
  }

  const replies = await getThreadReplies(threadId);

  const originalThread = {
    id: String(thread._id),
    text: thread.text,
    createdAt: thread.createdAt,
    authorId: String(thread.author._id),
    currentUserId: String(user._id),
    author: {
      name: thread.author.name,
      username: thread.author.username,
      image: thread.author.image,
    },
  };

  const replyThreads = replies.flatMap((reply) => {
    if (!reply.author) {
      return [];
    }

    return [
      {
        id: String(reply._id),
        text: reply.text,
        createdAt: reply.createdAt,
        authorId: String(reply.author._id),
        currentUserId: String(user._id),
        author: {
          name: reply.author.name,
          username: reply.author.username,
          image: reply.author.image,
        },
      },
    ];
  });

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
