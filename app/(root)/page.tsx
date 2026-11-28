import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import ThreadComposer from "@/components/forms/ThreadComposer";
import ThreadCard from "@/components/threads/ThreadCard";
import { getFeedThreads } from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

export default async function Home() {
  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);

  if (!user) {
    redirect("/onboarding");
  }

  const threads = await getFeedThreads();

  const feedThreads = threads.flatMap((thread) => {
    if (!thread.author) {
      return [];
    }

    return [
      {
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
      },
    ];
  });

  return (
    <section>
      <h1 className="head-text text-left">Home</h1>

      <div className="mt-6 border-b border-dark-4 pb-6">
        <ThreadComposer />
      </div>

      <div className="mt-1 flex flex-col">
        {feedThreads.length === 0 ? (
          <p className="no-result">No threads yet. Be the first to post!</p>
        ) : (
          feedThreads.map((thread) => (
            <ThreadCard key={thread.id} {...thread} />
          ))
        )}
      </div>
    </section>
  );
}
