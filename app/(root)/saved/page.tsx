import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import InfiniteSavedFeed from "@/components/threads/InfiniteSavedFeed";
import { getPaginatedBookmarkedThreads } from "@/database/actions/bookmark.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { buildThreadCardData } from "@/lib/utils/thread.utils";

const INITIAL_SAVED_LIMIT = 10;

export default async function SavedPage() {
  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);

  if (!user) {
    redirect("/onboarding");
  }

  const { threads, nextCursor, hasMore } = await getPaginatedBookmarkedThreads(
    user._id,
    { limit: INITIAL_SAVED_LIMIT },
  );

  const savedThreads = await buildThreadCardData(threads, user._id);

  return (
    <section>
      <h1 className="head-text text-left">Saved</h1>

      <InfiniteSavedFeed
        initialThreads={savedThreads}
        initialNextCursor={nextCursor}
        initialHasMore={hasMore}
        pageSize={INITIAL_SAVED_LIMIT}
      />
    </section>
  );
}
