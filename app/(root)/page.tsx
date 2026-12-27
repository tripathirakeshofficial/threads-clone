import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import ThreadComposer from "@/components/forms/ThreadComposer";
import InfiniteThreadFeed from "@/components/threads/InfiniteThreadFeed";
import { getPaginatedFeedThreads } from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { buildThreadCardData } from "@/lib/utils/thread.utils";

const INITIAL_FEED_LIMIT = 10;

export default async function Home() {
  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);

  if (!user) {
    redirect("/onboarding");
  }

  const { threads, nextCursor, hasMore } = await getPaginatedFeedThreads({
    limit: INITIAL_FEED_LIMIT,
    excludeAuthorId: user._id,
  });

  const feedThreads = await buildThreadCardData(threads, user._id);

  return (
    <section>
      <h1 className="head-text text-left">Home</h1>

      <div className="mt-6 border-b border-dark-4 pb-6">
        <ThreadComposer />
      </div>

      <InfiniteThreadFeed
        initialThreads={feedThreads}
        initialNextCursor={nextCursor}
        initialHasMore={hasMore}
        pageSize={INITIAL_FEED_LIMIT}
      />
    </section>
  );
}
