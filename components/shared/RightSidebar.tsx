import type { Types } from "mongoose";
import Image from "next/image";
import Link from "next/link";

import RightSidebarSection from "@/components/shared/RightSidebarSection";
import { getExploreCommunities } from "@/database/actions/community-discovery.actions";
import { getTrendingHashtags } from "@/database/actions/hashtag-search.actions";
import { getSuggestedUsers } from "@/database/actions/user-search.actions";

interface RightSidebarProps {
  currentUserId: Types.ObjectId;
}

const RightSidebar = async ({ currentUserId }: RightSidebarProps) => {
  const [communitiesData, suggestedUsers, trendingHashtags] = await Promise.all(
    [
      getExploreCommunities(1, 5),
      getSuggestedUsers(currentUserId, 5),
      getTrendingHashtags(5),
    ],
  );

  const communities = communitiesData.communities;

  return (
    <section className="custom-scrollbar rightsidebar">
      <RightSidebarSection title="Suggested Communities">
        {communities.length > 0 ? (
          communities.map((community) => (
            <Link
              key={String(community._id)}
              href={`/communities/${community.publicId}`}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg p-1.5 transition-colors hover:bg-dark-4/60"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Image
                  src={community.image || "/assets/community.svg"}
                  alt={community.name}
                  width={28}
                  height={28}
                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-subtle-semibold text-light-1">
                    {community.name}
                  </p>
                  <p className="truncate text-tiny-medium text-light-4">
                    {community.memberCount}{" "}
                    {community.memberCount === 1 ? "member" : "members"}
                  </p>
                </div>
              </div>
            </Link>
          ))
        ) : (
          <p className="text-tiny-medium text-light-4">
            No communities to suggest right now.
          </p>
        )}
      </RightSidebarSection>

      <RightSidebarSection title="Suggested Users">
        {suggestedUsers.length > 0 ? (
          suggestedUsers.map((user) => (
            <Link
              key={String(user._id)}
              href={`/@${user.username}`}
              className="flex min-w-0 items-center gap-2 rounded-lg p-1.5 transition-colors hover:bg-dark-4/60"
            >
              <Image
                src={user.image || "/assets/user.svg"}
                alt={user.name}
                width={28}
                height={28}
                className="h-7 w-7 shrink-0 rounded-full object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-subtle-semibold text-light-1">
                  {user.name}
                </p>
                <p className="truncate text-tiny-medium text-light-4">
                  @{user.username}
                </p>
              </div>
            </Link>
          ))
        ) : (
          <p className="text-tiny-medium text-light-4">
            No users to suggest right now.
          </p>
        )}
      </RightSidebarSection>

      <RightSidebarSection title="Trending Hashtags">
        {trendingHashtags.length > 0 ? (
          trendingHashtags.map((item) => (
            <Link
              key={item.tag}
              href={`/search?q=${encodeURIComponent(`#${item.tag}`)}&tab=threads`}
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-dark-4/60"
            >
              <span className="truncate text-subtle-medium text-primary-500">
                #{item.tag}
              </span>
              <span className="shrink-0 text-tiny-medium text-light-4">
                {item.count}
              </span>
            </Link>
          ))
        ) : (
          <p className="text-tiny-medium text-light-4">
            No trending hashtags yet.
          </p>
        )}
      </RightSidebarSection>
    </section>
  );
};

export default RightSidebar;
