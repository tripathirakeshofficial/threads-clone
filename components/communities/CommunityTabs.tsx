"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const tabs = [
  { label: "Threads", value: "threads" },
  { label: "Members", value: "members" },
  { label: "About", value: "about" },
];

const CommunityTabs = () => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") ?? "threads";

  return (
    <nav
      aria-label="Community navigation"
      className="flex w-full border-b border-dark-4"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.value;

        return (
          <Link
            key={tab.value}
            href={`${pathname}?tab=${tab.value}`}
            scroll={false}
            aria-current={isActive ? "page" : undefined}
            className={`relative flex-1 px-4 py-3 text-center text-sm font-semibold transition-colors ${
              isActive ? "text-light-1" : "text-gray-400 hover:text-light-2"
            }`}
          >
            {tab.label}

            {isActive && (
              <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary-500" />
            )}
          </Link>
        );
      })}
    </nav>
  );
};

export default CommunityTabs;
