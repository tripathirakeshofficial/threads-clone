import { currentUser } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import { redirect } from "next/navigation";

import HomeComposerTrigger from "@/components/threads/HomeComposerTrigger";
import InfiniteThreadFeed from "@/components/threads/InfiniteThreadFeed";
import { getJoinedCommunitiesByUserId } from "@/database/actions/community-membership.actions";
import {
  DEFAULT_CONTENT_PREFERENCES,
  getUserContentPreferences,
} from "@/database/actions/settings.actions";
import { getPaginatedFeedThreads } from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import Follow from "@/database/models/follow.model";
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

  const [contentPreferences, joinedCommunities] = await Promise.all([
    getUserContentPreferences(user._id),
    getJoinedCommunitiesByUserId(user._id),
  ]);

  const prefs = contentPreferences ?? DEFAULT_CONTENT_PREFERENCES;

  let authorIds: Types.ObjectId[] | null = null;
  if (prefs.defaultFeed === "following") {
    const activeFollows = await Follow.find({
      follower: user._id,
      status: "active",
    })
      .select("following")
      .lean<Array<{ following: Types.ObjectId }>>();

    authorIds = activeFollows.map((follow) => follow.following);
  }

  const { threads, nextCursor, hasMore } = await getPaginatedFeedThreads({
    limit: INITIAL_FEED_LIMIT,
    excludeAuthorId: authorIds ? null : user._id,
    authorIds,
    hiddenWords: prefs.hiddenWords,
  });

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
        hideSensitiveMedia={prefs.hideSensitiveMedia}
      />
    </section>
  );
}
