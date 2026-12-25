"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { sidebarLinks } from "@/constants";

const ACTIVITY_READ_EVENT = "threads:activity-read";

interface BottombarProps {
  profileUrl: string;
  unreadActivityCount?: number;
}

const Bottombar = ({ profileUrl, unreadActivityCount = 0 }: BottombarProps) => {
  const pathname = usePathname();
  const [badgeCount, setBadgeCount] = useState(unreadActivityCount);

  useEffect(() => {
    setBadgeCount(unreadActivityCount);
  }, [unreadActivityCount]);

  useEffect(() => {
    const handleActivityRead = () => {
      setBadgeCount(0);
    };

    window.addEventListener(ACTIVITY_READ_EVENT, handleActivityRead);
    return () => {
      window.removeEventListener(ACTIVITY_READ_EVENT, handleActivityRead);
    };
  }, []);

  return (
    <section className="bottombar">
      <div className="bottombar_container">
        {sidebarLinks.map((link) => {
          const isProfileLink = link.label === "Profile";
          const isActivityLink = link.route === "/activity";
          const href = isProfileLink ? profileUrl : link.route;

          const isActive = isProfileLink
            ? pathname === profileUrl
            : link.route === "/"
              ? pathname === "/"
              : pathname === link.route ||
                pathname.startsWith(`${link.route}/`);

          return (
            <Link
              href={href}
              key={link.label}
              className={`bottombar_link ${isActive ? "bg-primary-500" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="relative inline-flex">
                <Image
                  src={link.imgURL}
                  alt={link.label}
                  width={24}
                  height={24}
                  className={isActive ? "" : "invert dark:invert-0"}
                />
                {isActivityLink && badgeCount > 0 && (
                  <span
                    aria-label={`${badgeCount} unread activities`}
                    className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary-500 ring-2 ring-white dark:ring-dark-1"
                  />
                )}
              </span>
              <p className="text-subtle-medium text-light-1 max-sm:hidden">
                {link.label.split(/\s+/)[0]}
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

export default Bottombar;
