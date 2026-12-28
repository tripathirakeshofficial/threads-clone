import { auth } from "@clerk/nextjs/server";
import type { ReactNode } from "react";

import Bottombar from "@/components/shared/Bottombar";
import LeftSidebar from "@/components/shared/LeftSidebar";
import RightSidebar from "@/components/shared/RightSidebar";
import Topbar from "@/components/shared/Topbar";
import { getUnreadActivityCount } from "@/database/actions/activity.actions";
import { getJoinedCommunitiesByUserId } from "@/database/actions/community-membership.actions";
import { getUnreadMessagesCount } from "@/database/actions/message.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

const PublicLayout = async ({ children }: { children: ReactNode }) => {
  const { userId } = await auth();

  const user = userId ? await getUserByClerkId(userId) : null;
  const authorId = user?._id?.toString();

  const [unreadActivityCount, unreadMessagesCount, joinedCommunities] =
    user?._id
      ? await Promise.all([
          getUnreadActivityCount(user._id),
          getUnreadMessagesCount(user._id),
          getJoinedCommunitiesByUserId(user._id),
        ])
      : [0, 0, []];

  return (
    <>
      <Topbar />

      <main
        className={
          user
            ? "flex flex-col md:grid md:h-screen md:grid-cols-10 md:items-start md:overflow-hidden xl:grid-cols-[240px_minmax(0,1fr)_280px]"
            : "flex flex-col"
        }
      >
        {user && (
          <LeftSidebar
            profileUrl={`/@${user.username}`}
            unreadActivityCount={unreadActivityCount}
            unreadMessagesCount={unreadMessagesCount}
            authorId={authorId}
            authorUsername={user.username}
            authorImage={user.image}
            joinedCommunities={joinedCommunities}
          />
        )}

        <section
          className={
            user
              ? "custom-scrollbar main-container md:col-span-6 xl:col-span-1"
              : "main-container"
          }
        >
          <div className="w-full max-w-4xl">{children}</div>
        </section>

        {user && <RightSidebar currentUserId={user._id} />}
      </main>

      {user && (
        <Bottombar
          profileUrl={`/@${user.username}`}
          unreadActivityCount={unreadActivityCount}
          authorId={authorId}
          authorUsername={user.username}
          authorImage={user.image}
          joinedCommunities={joinedCommunities}
        />
      )}
    </>
  );
};

export default PublicLayout;
