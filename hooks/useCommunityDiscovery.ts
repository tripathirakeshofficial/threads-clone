import { useEffect, useRef, useState } from "react";

import {
  fetchExploreCommunities,
  fetchJoinedCommunities,
  fetchSuggestedCommunities,
} from "@/lib/actions/community-discovery.actions";

export type CommunityTab = "joined" | "suggested" | "explore";

export interface CommunityData {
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

export interface CommunityListData {
  communities: CommunityData[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const MIN_SEARCH_LENGTH = 3;
export const MAX_SEARCH_LENGTH = 100;
const PAGE_LIMIT = 12;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Manages community discovery tabs, debounced search (gated by MIN_SEARCH_LENGTH),
 * pagination, and race-condition-safe fetching.
 */
export const useCommunityDiscovery = (initialTab: CommunityTab = "explore") => {
  const [activeTab, setActiveTab] = useState<CommunityTab>(initialTab);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [retryVersion, setRetryVersion] = useState(0);

  const [communityData, setCommunityData] = useState<CommunityListData | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const requestIdRef = useRef(0);

  // Debounce only search input so tab switches, pagination, and retries fire immediately
  useEffect(() => {
    const normalized = searchTerm.trim();
    const effective = normalized.length >= MIN_SEARCH_LENGTH ? normalized : "";

    if (effective === debouncedSearchTerm) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setDebouncedSearchTerm(effective);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeoutId);
  }, [searchTerm, debouncedSearchTerm]);

  useEffect(() => {
    const currentRequestId = ++requestIdRef.current;

    const loadCommunities = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result =
          activeTab === "joined"
            ? await fetchJoinedCommunities(
                currentPage,
                PAGE_LIMIT,
                debouncedSearchTerm,
              )
            : activeTab === "suggested"
              ? await fetchSuggestedCommunities(
                  currentPage,
                  PAGE_LIMIT,
                  debouncedSearchTerm,
                )
              : await fetchExploreCommunities(
                  currentPage,
                  PAGE_LIMIT,
                  debouncedSearchTerm,
                );

        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        if (!result.success || !result.data) {
          setCommunityData(null);
          setError(result.message || "Unable to retrieve Communities.");
          return;
        }

        setCommunityData(result.data as CommunityListData);
      } catch {
        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        setCommunityData(null);
        setError("Something went wrong. Please try again.");
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    };

    void loadCommunities();

    return () => {
      requestIdRef.current += 1;
    };
  }, [activeTab, currentPage, debouncedSearchTerm, retryVersion]);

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

  return {
    activeTab,
    searchTerm,
    isSearching: debouncedSearchTerm.length >= MIN_SEARCH_LENGTH,
    communityData,
    isLoading,
    error,
    handleSearchChange,
    handleTabChange,
    handlePageChange,
    handleRetry,
  };
};
