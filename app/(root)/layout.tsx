import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import Bottombar from "@/components/shared/Bottombar";
import LeftSidebar from "@/components/shared/LeftSidebar";
import RightSidebar from "@/components/shared/RightSidebar";
import Topbar from "@/components/shared/Topbar";
import { getUnreadActivityCount } from "@/database/actions/activity.actions";
import { getJoinedCommunitiesByUserId } from "@/database/actions/community-membership.actions";
import { getUnreadMessagesCount } from "@/database/actions/message.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

const RootGroupLayout = async ({ children }: { children: ReactNode }) => {
  // Require an authenticated Clerk session.
  const { userId } = await auth.protect();

  // Ensure the authenticated user has completed application onboarding.
  const existingUser = await getUserByClerkId(userId);

  if (!existingUser) {
    redirect("/onboarding");
  }

  const profileUrl = `/@${existingUser.username}`;
  const authorId = existingUser._id?.toString();

  const [unreadActivityCount, unreadMessagesCount, joinedCommunities] =
    existingUser._id
      ? await Promise.all([
          getUnreadActivityCount(existingUser._id),
          getUnreadMessagesCount(existingUser._id),
          getJoinedCommunitiesByUserId(existingUser._id),
        ])
      : [0, 0, []];

  return (
    <>
      <Topbar />
      <main className="flex flex-col md:grid md:h-screen md:grid-cols-10 md:items-start md:overflow-hidden xl:grid-cols-[240px_minmax(0,1fr)_280px]">
        <LeftSidebar
          profileUrl={profileUrl}
          unreadActivityCount={unreadActivityCount}
          unreadMessagesCount={unreadMessagesCount}
          authorId={authorId}
          authorUsername={existingUser.username}
          authorImage={existingUser.image}
          joinedCommunities={joinedCommunities}
        />
        <section className="custom-scrollbar main-container md:col-span-6 xl:col-span-1">
          <div className="w-full max-w-4xl">{children}</div>
        </section>
        <RightSidebar currentUserId={existingUser._id} />
      </main>
      <Bottombar
        profileUrl={profileUrl}
        unreadActivityCount={unreadActivityCount}
        authorId={authorId}
        authorUsername={existingUser.username}
        authorImage={existingUser.image}
        joinedCommunities={joinedCommunities}
      />
    </>
  );
};

export default RootGroupLayout;
