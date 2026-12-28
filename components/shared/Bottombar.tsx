"use client";

import { Bookmark, Plus, Send } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";

import CreateThreadModal, {
  type JoinedCommunityOption,
} from "@/components/shared/CreateThreadModal";
import { sidebarLinks } from "@/constants";

interface BottombarProps {
  profileUrl: string;
  unreadActivityCount?: number;
  authorId?: string;
  authorUsername?: string;
  authorImage?: string;
  joinedCommunities?: JoinedCommunityOption[];
}

const Bottombar = ({
  profileUrl,
  authorId,
  authorUsername,
  authorImage,
  joinedCommunities = [],
}: BottombarProps) => {
  const pathname = usePathname();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  return (
    <section className="bottombar">
      <div className="bottombar_container grid w-full grid-cols-7 items-center gap-1 px-2">
        {sidebarLinks.map((link, index) => {
          const isProfile = link.label === "Profile";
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
