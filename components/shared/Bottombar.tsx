"use client";

import { Bookmark, Send } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { sidebarLinks } from "@/constants";

interface BottombarProps {
  profileUrl: string;
  unreadActivityCount?: number;
}

const Bottombar = ({ profileUrl }: BottombarProps) => {
  const pathname = usePathname();

  return (
    <section className="bottombar">
      <div className="bottombar_container grid w-full grid-cols-7 items-center gap-1 px-2">
        {sidebarLinks.map((link) => {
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
            <Link
              href={href}
              key={link.label}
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
          );
        })}
      </div>
    </section>
  );
};

export default Bottombar;
