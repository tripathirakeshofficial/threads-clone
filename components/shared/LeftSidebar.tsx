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

  return (
    <section className="custom-scrollbar leftsidebar">
      <div className="flex w-full flex-1 flex-col gap-6 px-6">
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
              className={`leftsidebar_link ${isActive ? "bg-primary-500" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <Image
                src={link.imgURL}
                alt={link.label}
                width={24}
                height={24}
              />
              <p className="text-light-1 max-lg:hidden">{link.label}</p>
            </Link>
          );
        })}
      </div>

      <div className="mt-auto px-6 pt-6">
        <SignOutButton>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-4 rounded-lg p-4 text-light-2 hover:bg-dark-3"
          >
            <Image src="/assets/logout.svg" alt="" width={24} height={24} />
            <span className="max-lg:hidden">Logout</span>
          </button>
        </SignOutButton>
      </div>
    </section>
  );
};

export default LeftSidebar;
