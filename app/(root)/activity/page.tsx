import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import ActivityFeedClient from "@/components/activity/ActivityFeedClient";
import connectToDatabase from "@/database";
import {
  getActivityFeed,
  type ActivityFilter,
} from "@/database/actions/activity.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import User from "@/database/models/user.model";

const VALID_FILTERS: ReadonlySet<ActivityFilter> = new Set([
  "all",
  "follows",
  "likes",
  "replies",
  "mentions",
  "communities",
]);

interface ActivityPageProps {
  searchParams?: Promise<{ tab?: string }>;
}

const ActivityPage = async ({ searchParams }: ActivityPageProps) => {
  const { userId } = await auth.protect();
  const existingUser = await getUserByClerkId(userId);

  if (!existingUser) {
    redirect("/onboarding");
  }

  await connectToDatabase();
  const userDoc = await User.findById(existingUser._id)
    .select("readActivityIds")
    .lean<{ readActivityIds?: string[] } | null>();

  const resolvedParams = searchParams ? await searchParams : undefined;
  const rawTab = resolvedParams?.tab as ActivityFilter | undefined;
  const initialFilter: ActivityFilter =
    rawTab && VALID_FILTERS.has(rawTab) ? rawTab : "all";

  const initialFeed = await getActivityFeed(existingUser._id, {
    filter: initialFilter,
    limit: 20,
  });

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-heading2-bold text-light-1">Activity</h1>
        <p className="text-small-regular text-light-4">
          Stay up to date with follows, likes, replies, mentions, and
          communities.
        </p>
      </header>

      <ActivityFeedClient
        initialFeed={initialFeed}
        initialFilter={initialFilter}
        initialReadActivityIds={userDoc?.readActivityIds ?? []}
      />
    </section>
  );
};

export default ActivityPage;
