"use client";

import { SignOutButton } from "@clerk/nextjs";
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

const ACTIVITY_READ_EVENT = "threads:activity-read";

interface ActivityReadEventDetail {
  unreadCount?: number;
  delta?: number;
}

interface LeftSidebarProps {
  profileUrl: string;
  unreadActivityCount?: number;
  unreadMessagesCount?: number;
  authorId?: string;
  authorUsername?: string;
  authorImage?: string;
  joinedCommunities?: JoinedCommunityOption[];
}

const LeftSidebar = ({
  profileUrl,
  unreadActivityCount = 0,
  unreadMessagesCount = 0,
  authorId,
  authorUsername,
  authorImage,
  joinedCommunities = [],
}: LeftSidebarProps) => {
  const pathname = usePathname();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Sync unread activity & DM counts via visibility-aware polling on Vercel Hobby.
  const {
    unreadActivity: badgeCount,
    unreadConversations: messagesBadgeCount,
    setUnreadActivity,
  } = useRealtimeCounts({
    initialUnreadActivity: unreadActivityCount,
    initialUnreadConversations: unreadMessagesCount,
  });

  useEffect(() => {
    setUnreadActivity(unreadActivityCount);
  }, [unreadActivityCount, setUnreadActivity]);

  useEffect(() => {
    const handleActivityRead = (event: Event) => {
      const customEvent = event as CustomEvent<ActivityReadEventDetail>;
      const detail = customEvent.detail;

      if (typeof detail?.unreadCount === "number") {
        setUnreadActivity(Math.max(0, detail.unreadCount));
      } else if (typeof detail?.delta === "number") {
        setUnreadActivity((prev) => Math.max(0, prev + detail.delta!));
      } else {
        setUnreadActivity(0);
      }
    };

    window.addEventListener(ACTIVITY_READ_EVENT, handleActivityRead);
    return () => {
      window.removeEventListener(ACTIVITY_READ_EVENT, handleActivityRead);
    };
  }, [setUnreadActivity]);

  const isSettingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");
  const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);
  const messagesBadgeLabel =
    messagesBadgeCount > 99 ? "99+" : String(messagesBadgeCount);

  return (
    <section className="custom-scrollbar leftsidebar">
      <div className="flex w-full flex-1 flex-col gap-6 px-4">
        {sidebarLinks.map((link, index) => {
          const isProfileLink = link.label === "Profile";
          const isActivityLink = link.route === "/activity";
          const isConversationsLink = link.route === "/conversations";
          const isSavedLink = link.route === "/saved";
          const href = isProfileLink ? profileUrl : link.route;

          const isActive = isProfileLink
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
                  className="leftsidebar_link w-full cursor-pointer items-center gap-3 rounded-xl border border-dark-4 bg-dark-3 py-3 text-left shadow-sm transition-colors hover:bg-dark-4"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center">
                    <Plus
                      className="size-5 text-light-1"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-small-medium leading-5 text-light-1 max-lg:hidden">
                    Create
                  </span>
                </button>
              )}

              <Link
                href={href}
                className={`leftsidebar_link items-center gap-3 py-3 ${
                  isActive ? "bg-primary-500 text-white" : "hover:bg-dark-3"
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="flex size-5 shrink-0 items-center justify-center">
                  {isSavedLink ? (
                    <Bookmark
                      className={`size-5 ${
                        isActive ? "text-white" : "text-light-1"
                      }`}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : isConversationsLink ? (
                    <Send
                      className={`size-5 ${
                        isActive ? "text-white" : "text-light-1"
                      }`}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <Image
                      src={link.imgURL}
                      alt=""
                      width={20}
                      height={20}
                      className={`size-5 object-contain ${
                        isActive ? "" : "invert dark:invert-0"
                      }`}
                    />
                  )}
                </span>
                <span
                  className={`text-small-medium leading-5 max-lg:hidden ${
                    isActive ? "text-white" : "text-light-1"
                  }`}
                >
                  {link.label}
                </span>
                {isActivityLink && badgeCount > 0 && (
                  <span
                    aria-label={`${badgeCount} unread activities`}
                    className={`ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-semibold leading-none tabular-nums max-lg:hidden ${
                      isActive
                        ? "bg-white text-primary-500"
                        : "bg-primary-500 text-white"
                    }`}
                  >
                    {badgeLabel}
                  </span>
                )}
                {isConversationsLink && messagesBadgeCount > 0 && (
                  <span
                    aria-label={`${messagesBadgeCount} unread conversations`}
                    className={`ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-semibold leading-none tabular-nums max-lg:hidden ${
                      isActive
                        ? "bg-white text-primary-500"
                        : "bg-primary-500 text-white"
                    }`}
                  >
                    {messagesBadgeLabel}
                  </span>
                )}
              </Link>
            </Fragment>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col gap-4 px-4 pt-6">
        <Link
          href="/settings"
          className={`leftsidebar_link items-center gap-3 py-3 ${
            isSettingsActive ? "bg-primary-500 text-white" : "hover:bg-dark-3"
          }`}
          aria-current={isSettingsActive ? "page" : undefined}
        >
          <span className="flex size-5 shrink-0 items-center justify-center">
            <Image
              src="/assets/settings.svg"
              alt=""
              width={20}
              height={20}
              className={`size-5 object-contain ${
                isSettingsActive ? "" : "invert dark:invert-0"
              }`}
            />
          </span>
          <span
            className={`text-small-medium leading-5 max-lg:hidden ${
              isSettingsActive ? "text-white" : "text-light-1"
            }`}
          >
            Settings
          </span>
        </Link>

        <SignOutButton redirectUrl="/sign-in">
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 py-3 text-small-medium leading-5 text-light-2 hover:bg-dark-3"
          >
            <span className="flex size-5 shrink-0 items-center justify-center">
              <Image
                src="/assets/logout.svg"
                alt=""
                width={20}
                height={20}
                className="size-5 object-contain invert dark:invert-0"
              />
            </span>
            <span className="max-lg:hidden">Logout</span>
          </button>
        </SignOutButton>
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

export default LeftSidebar;
