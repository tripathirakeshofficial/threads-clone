"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import CommunityCard from "@/components/communities/CommunityCard";
import SearchInput from "@/components/search/SearchInput";
import SearchPagination from "@/components/search/SearchPagination";
import { Button } from "@/components/ui/button";
import {
  fetchExploreCommunities,
  fetchJoinedCommunities,
  fetchSuggestedCommunities,
} from "@/lib/actions/community-discovery.actions";

type CommunityTab = "joined" | "suggested" | "explore";

interface CommunityData {
  publicId: string;
  name: string;
  description: string;
  image: string;
  visibility: "public" | "private";
  memberCount: number;
  ownerId: {
    name: string;
    username: string;
    image: string;
  };
}

interface CommunityListData {
  communities: CommunityData[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const COMMUNITY_TABS: {
  value: CommunityTab;
  label: string;
}[] = [
  { value: "joined", label: "Joined" },
  { value: "suggested", label: "Suggested" },
  { value: "explore", label: "Explore" },
];

const MIN_SEARCH_LENGTH = 3;
const MAX_SEARCH_LENGTH = 100;
const PAGE_LIMIT = 12;

interface CommunityHubProps {
  initialTab?: CommunityTab;
}

const CommunityHub = ({ initialTab = "explore" }: CommunityHubProps) => {
  const [activeTab, setActiveTab] = useState<CommunityTab>(initialTab);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [retryVersion, setRetryVersion] = useState(0);

  const [communityData, setCommunityData] = useState<CommunityListData | null>(
    null,
  );

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const requestId = useRef(0);

  const normalizedSearchTerm = searchTerm.trim();
  const canSearch = normalizedSearchTerm.length >= MIN_SEARCH_LENGTH;

  useEffect(() => {
    const currentRequestId = ++requestId.current;

    const loadCommunities = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result =
          activeTab === "joined"
            ? await fetchJoinedCommunities(
                currentPage,
                PAGE_LIMIT,
                normalizedSearchTerm,
              )
            : activeTab === "suggested"
              ? await fetchSuggestedCommunities(
                  currentPage,
                  PAGE_LIMIT,
                  normalizedSearchTerm,
                )
              : await fetchExploreCommunities(
                  currentPage,
                  PAGE_LIMIT,
                  normalizedSearchTerm,
                );

        if (currentRequestId !== requestId.current) {
          return;
        }

        if (!result.success || !result.data) {
          setCommunityData(null);
          setError(result.message || "Unable to retrieve Communities.");
          return;
        }

        setCommunityData(result.data as CommunityListData);

        if (result.data.page !== currentPage) {
          setCurrentPage(result.data.page);
        }
      } catch {
        if (currentRequestId !== requestId.current) {
          return;
        }

        setCommunityData(null);
        setError("Something went wrong. Please try again.");
      } finally {
        if (currentRequestId === requestId.current) {
          setIsLoading(false);
        }
      }
    };

    const timeoutId = setTimeout(() => {
      void loadCommunities();
    }, 300);

    return () => {
      clearTimeout(timeoutId);
      requestId.current += 1;
    };
  }, [activeTab, currentPage, normalizedSearchTerm, retryVersion]);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  const handleTabChange = (tab: CommunityTab) => {
    setActiveTab(tab);
    setCurrentPage(1);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleRetry = () => {
    setRetryVersion((version) => version + 1);
  };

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
        onSubmit={() => setCurrentPage(1)}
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
                  {canSearch
                    ? "No Communities found."
                    : activeTab === "joined"
                      ? "You haven't joined any Communities yet."
                      : activeTab === "suggested"
                        ? "No suggested Communities available."
                        : "No Communities available yet."}
                </p>

                <p className="mt-2 text-sm text-gray-500">
                  {canSearch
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
