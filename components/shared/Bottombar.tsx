"use client";

import { Bookmark, Plus, Send } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";

import CreateThreadModal, {
  type JoinedCommunityOption,
} from "@/components/shared/CreateThreadModal";
import { sidebarLinks } from "@/constants";
import { useRealtimeCounts } from "@/hooks/useRealtimeCounts";

interface BottombarProps {
  profileUrl: string;
  unreadActivityCount?: number;
  unreadMessagesCount?: number;
  authorId?: string;
  authorUsername?: string;
  authorImage?: string;
  joinedCommunities?: JoinedCommunityOption[];
}

const Bottombar = ({
  profileUrl,
  unreadActivityCount = 0,
  unreadMessagesCount = 0,
  authorId,
  authorUsername,
  authorImage,
  joinedCommunities = [],
}: BottombarProps) => {
  const pathname = usePathname();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Keep mobile bottom-bar badges in sync with background activity & DM updates.
  const { unreadActivity, unreadConversations, setUnreadActivity } =
    useRealtimeCounts({
      initialUnreadActivity: unreadActivityCount,
      initialUnreadConversations: unreadMessagesCount,
    });

  useEffect(() => {
    setUnreadActivity(unreadActivityCount);
  }, [unreadActivityCount, setUnreadActivity]);

  const activityBadgeLabel =
    unreadActivity > 99 ? "99+" : String(unreadActivity);
  const messagesBadgeLabel =
    unreadConversations > 99 ? "99+" : String(unreadConversations);

  return (
    <section className="bottombar">
      <div className="bottombar_container grid w-full grid-cols-7 items-center gap-1 px-2">
        {sidebarLinks.map((link, index) => {
          const isProfile = link.label === "Profile";
          const isActivityLink = link.route === "/activity";
          const isConversationsLink = link.route === "/conversations";
          const isSavedLink = link.route === "/saved";
          const href = isProfile ? profileUrl : link.route;

          const isActive = isProfile
            ? pathname === profileUrl
            : link.route === "/"
              ? pathname === "/"
              : pathname === link.route ||
                pathname.startsWith(`${link.route}/`);

          return (
            <Fragment key={link.label}>
              {index === 3 && (
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(true)}
                  aria-label="Create thread"
                  title="Create thread"
                  className="bottombar_link flex h-12 w-full cursor-pointer items-center justify-center rounded-xl border border-dark-4 bg-dark-3 text-light-1 shadow-sm transition-colors hover:bg-dark-4"
                >
                  <span className="relative inline-flex size-6 shrink-0 items-center justify-center">
                    <Plus
                      className="size-6 text-light-1"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  </span>
                </button>
              )}

              <Link
                href={href}
                aria-label={link.label}
                title={link.label}
                className={`bottombar_link flex h-12 w-full items-center justify-center rounded-xl transition-colors ${
                  isActive ? "bg-primary-500" : "hover:bg-dark-3"
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="relative inline-flex size-6 shrink-0 items-center justify-center">
                  {isSavedLink ? (
                    <Bookmark
                      className={`size-6 ${
                        isActive ? "text-white" : "text-light-1"
                      }`}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : isConversationsLink ? (
                    <Send
                      className={`size-6 ${
                        isActive ? "text-white" : "text-light-1"
                      }`}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <Image
                      src={link.imgURL}
                      alt=""
                      width={24}
                      height={24}
                      className={`size-6 object-contain ${
                        isActive ? "" : "invert dark:invert-0"
                      }`}
                    />
                  )}
                  {isActivityLink && unreadActivity > 0 && (
                    <span
                      aria-label={`${unreadActivity} unread activities`}
                      className={`absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none tabular-nums ${
                        isActive
                          ? "bg-white text-primary-500"
                          : "bg-primary-500 text-white"
                      }`}
                    >
                      {activityBadgeLabel}
                    </span>
                  )}
                  {isConversationsLink && unreadConversations > 0 && (
                    <span
                      aria-label={`${unreadConversations} unread conversations`}
                      className={`absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none tabular-nums ${
                        isActive
                          ? "bg-white text-primary-500"
                          : "bg-primary-500 text-white"
                      }`}
                    >
                      {messagesBadgeLabel}
                    </span>
                  )}
                </span>
              </Link>
            </Fragment>
          );
        })}
      </div>

      {authorId && authorUsername && authorImage && (
        <CreateThreadModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          authorId={authorId}
          authorUsername={authorUsername}
          authorImage={authorImage}
          joinedCommunities={joinedCommunities}
        />
      )}
    </section>
  );
};

export default Bottombar;
