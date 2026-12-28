import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import HomeComposerTrigger from "@/components/threads/HomeComposerTrigger";
import InfiniteThreadFeed from "@/components/threads/InfiniteThreadFeed";
import { getJoinedCommunitiesByUserId } from "@/database/actions/community-membership.actions";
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

  const [{ threads, nextCursor, hasMore }, joinedCommunities] =
    await Promise.all([
      getPaginatedFeedThreads({
        limit: INITIAL_FEED_LIMIT,
        excludeAuthorId: user._id,
      }),
      getJoinedCommunitiesByUserId(user._id),
    ]);

  const feedThreads = await buildThreadCardData(threads, user._id);

  return (
    <section>
      <HomeComposerTrigger
        authorId={String(user._id)}
        authorUsername={user.username}
        authorImage={user.image || ""}
        joinedCommunities={joinedCommunities}
      />

      <InfiniteThreadFeed
        initialThreads={feedThreads}
        initialNextCursor={nextCursor}
        initialHasMore={hasMore}
        pageSize={INITIAL_FEED_LIMIT}
      />
    </section>
  );
}
