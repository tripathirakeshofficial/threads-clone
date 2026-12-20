"use client";

import Link from "next/link";

import CommunityCard from "@/components/communities/CommunityCard";
import SearchInput from "@/components/search/SearchInput";
import SearchPagination from "@/components/search/SearchPagination";
import { Button } from "@/components/ui/button";
import {
  type CommunityTab,
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  useCommunityDiscovery,
} from "@/hooks/useCommunityDiscovery";

const COMMUNITY_TABS: {
  value: CommunityTab;
  label: string;
}[] = [
  { value: "joined", label: "Joined" },
  { value: "suggested", label: "Suggested" },
  { value: "explore", label: "Explore" },
];

interface CommunityHubProps {
  initialTab?: CommunityTab;
}

const CommunityHub = ({ initialTab = "explore" }: CommunityHubProps) => {
  const {
    activeTab,
    searchTerm,
    isSearching,
    communityData,
    isLoading,
    error,
    handleSearchChange,
    handleTabChange,
    handlePageChange,
    handleRetry,
  } = useCommunityDiscovery(initialTab);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="head-text text-left">Communities</h1>
          <p className="mt-2 text-sm text-gray-500">
            Discover spaces and connect with people who share your interests.
          </p>
        </div>

        <Button asChild>
          <Link href="/communities/create">Create Community</Link>
        </Button>
      </div>

      <SearchInput
        value={searchTerm}
        minLength={MIN_SEARCH_LENGTH}
        maxLength={MAX_SEARCH_LENGTH}
        onChange={handleSearchChange}
        onSubmit={() => handlePageChange(1)}
      />

      <div
        role="tablist"
        aria-label="Community categories"
        className="flex items-center gap-6 overflow-x-auto border-b border-dark-4"
      >
        {COMMUNITY_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.value}
            onClick={() => handleTabChange(tab.value)}
            className={`relative whitespace-nowrap pb-3 text-sm font-medium transition-colors ${
              activeTab === tab.value
                ? "text-light-1 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary-500"
                : "text-gray-500 hover:text-light-1"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div aria-live="polite" aria-busy={isLoading}>
        {isLoading ? (
          <p className="py-12 text-center text-sm text-gray-500">
            Loading Communities...
          </p>
        ) : error ? (
          <div className="py-12 text-center">
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={handleRetry}
            >
              Try again
            </Button>
          </div>
        ) : communityData ? (
          <div className="flex flex-col gap-5">
            {communityData.communities.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {communityData.communities.map((community) => (
                  <CommunityCard
                    key={community.publicId}
                    community={community}
                  />
                ))}
              </div>
            ) : (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-light-1">
                  {isSearching
                    ? "No Communities found."
                    : activeTab === "joined"
                      ? "You haven't joined any Communities yet."
                      : activeTab === "suggested"
                        ? "No suggested Communities available."
                        : "No Communities available yet."}
                </p>

                <p className="mt-2 text-sm text-gray-500">
                  {isSearching
                    ? "Try a different search term."
                    : activeTab === "joined"
                      ? "Explore Communities and find a space that interests you."
                      : "Check back later for more Communities."}
                </p>
              </div>
            )}

            <SearchPagination
              currentPage={communityData.page}
              totalPages={communityData.totalPages}
              isLoading={isLoading}
              onPageChange={handlePageChange}
            />

            {communityData.total > 0 && (
              <p className="text-center text-xs text-gray-500">
                {communityData.total}{" "}
                {communityData.total === 1 ? "Community" : "Communities"} found
              </p>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
};

export default CommunityHub;
