"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { sidebarLinks } from "@/constants";

interface BottombarProps {
  profileUrl: string;
}

const Bottombar = ({ profileUrl }: BottombarProps) => {
  const pathname = usePathname();

  return (
    <section className="bottombar">
      <div className="bottombar_container">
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
              className={`bottombar_link ${isActive ? "bg-primary-500" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <Image
                src={link.imgURL}
                alt={link.label}
                width={24}
                height={24}
              />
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
