"use client";

import { SignOutButton } from "@clerk/nextjs";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { sidebarLinks } from "@/constants";

interface LeftSidebarProps {
  profileUrl: string;
}

const LeftSidebar = ({ profileUrl }: LeftSidebarProps) => {
  const pathname = usePathname();
  const isSettingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");

  return (
    <section className="custom-scrollbar leftsidebar">
      <div className="flex w-full flex-1 flex-col gap-3.5 px-4">
        {sidebarLinks.map((link) => {
          const isProfileLink = link.label === "Profile";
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
              className={`leftsidebar_link ${
                isActive ? "bg-primary-500 text-white" : "hover:bg-dark-3"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Image
                src={link.imgURL}
                alt={link.label}
                width={20}
                height={20}
                className={isActive ? "" : "invert dark:invert-0"}
              />
              <p
                className={`text-small-medium max-lg:hidden ${
                  isActive ? "text-white" : "text-light-1"
                }`}
              >
                {link.label}
              </p>
            </Link>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col gap-2.5 px-4 pt-4">
        <Link
          href="/settings"
          className={`leftsidebar_link ${
            isSettingsActive ? "bg-primary-500 text-white" : "hover:bg-dark-3"
          }`}
          aria-current={isSettingsActive ? "page" : undefined}
        >
          <Image
            src="/assets/settings.svg"
            alt=""
            width={20}
            height={20}
            className={isSettingsActive ? "" : "invert dark:invert-0"}
          />
          <span
            className={`text-small-medium max-lg:hidden ${
              isSettingsActive ? "text-white" : "text-light-1"
            }`}
          >
            Settings
          </span>
        </Link>

        <SignOutButton>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 py-2.5 text-small-medium text-light-2 hover:bg-dark-3"
          >
            <Image
              src="/assets/logout.svg"
              alt=""
              width={20}
              height={20}
              className="invert dark:invert-0"
            />
            <span className="max-lg:hidden">Logout</span>
          </button>
        </SignOutButton>
      </div>
    </section>
  );
};

export default LeftSidebar;
