import type { SearchTab } from "@/lib/validations/search";

interface SearchTabsProps {
  activeTab: SearchTab;
  canSearch: boolean;
  counts: {
    people: number;
    usernames: number;
    threads: number;
  } | null;
  onTabChange: (tab: SearchTab) => void;
}

const SEARCH_TABS: { value: SearchTab; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "people", label: "People" },
  { value: "usernames", label: "Usernames" },
  { value: "threads", label: "Threads" },
];

const SearchTabs = ({
  activeTab,
  canSearch,
  counts,
  onTabChange,
}: SearchTabsProps) => {
  const getTabCount = (tab: SearchTab): number => {
    if (!counts) {
      return 0;
    }

    if (tab === "top") {
      return counts.people + counts.usernames + counts.threads;
    }

    return counts[tab];
  };

  return (
    <div
      role="tablist"
      aria-label="Search categories"
      className="flex items-center gap-6 overflow-x-auto border-b border-dark-4"
    >
      {SEARCH_TABS.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.value}
          onClick={() => onTabChange(tab.value)}
          className={`relative whitespace-nowrap pb-3 text-sm font-medium transition-colors ${
            activeTab === tab.value
              ? "text-light-1 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary-500"
              : "text-gray-500 hover:text-light-1"
          }`}
        >
          {tab.label}

          {canSearch && counts && (
            <span className="ml-2 text-xs text-gray-500">
              {getTabCount(tab.value)}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};

export default SearchTabs;
