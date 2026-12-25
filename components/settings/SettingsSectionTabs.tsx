import Link from "next/link";

import type { SettingsSection } from "@/lib/validations/settings";

interface SettingsSectionTabsProps {
  activeSection: SettingsSection;
}

const SECTION_TABS: Array<{ id: SettingsSection; label: string }> = [
  { id: "privacy", label: "Privacy" },
  { id: "notifications", label: "Notifications" },
  { id: "content", label: "Content" },
  { id: "account", label: "Account" },
  { id: "appearance", label: "Appearance" },
];

export default function SettingsSectionTabs({
  activeSection,
}: SettingsSectionTabsProps) {
  return (
    <nav
      aria-label="Settings sections"
      className="flex flex-wrap gap-2 border-b border-dark-4 pb-4"
    >
      {SECTION_TABS.map((tab) => {
        const isActive = activeSection === tab.id;
        const href =
          tab.id === "privacy" ? "/settings" : `/settings?section=${tab.id}`;

        return (
          <Link
            key={tab.id}
            href={href}
            scroll={false}
            aria-current={isActive ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-small-medium transition-colors ${
              isActive
                ? "bg-primary-500 text-white"
                : "bg-dark-3 text-light-2 hover:bg-dark-4"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
