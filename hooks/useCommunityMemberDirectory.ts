import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  fetchCommunityMemberDirectory,
  updateCommunityMemberRole,
} from "@/lib/actions/community-member-directory.actions";

export type MemberRole = "owner" | "admin" | "moderator" | "member";
export type AssignableMemberRole = "admin" | "moderator" | "member";

export interface CommunityDirectoryMember {
  userId: string;
  name: string;
  username: string;
  image: string;
  bio: string;
  role: MemberRole;
  joinedAt: string | null;
}

export interface CommunityDirectoryData {
  members: CommunityDirectoryMember[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  canManageRoles?: boolean;
  currentUserId?: string;
}

export const MIN_SEARCH_LENGTH = 3;
export const MAX_SEARCH_LENGTH = 100;
const PAGE_LIMIT = 12;
const SEARCH_DEBOUNCE_MS = 300;

/**
- Manages community member directory search (debounced and gated by MIN_SEARCH_LENGTH),
- pagination, race-condition-safe fetching, and member role updates.
 */
export const useCommunityMemberDirectory = (publicId: string) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [retryVersion, setRetryVersion] = useState(0);

  const [directoryData, setDirectoryData] =
    useState<CommunityDirectoryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  // Debounce only search input so initial loads, pagination, and retries fire immediately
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

    const loadMembers = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await fetchCommunityMemberDirectory(
          publicId,
          currentPage,
          PAGE_LIMIT,
          debouncedSearchTerm,
        );

        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        if (!result.success || !result.data) {
          setDirectoryData(null);
          setError(result.message || "Unable to retrieve Community members.");
          return;
        }

        setDirectoryData(result.data as CommunityDirectoryData);
      } catch {
        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        setDirectoryData(null);
        setError("Something went wrong. Please try again.");
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    };

    void loadMembers();

    return () => {
      requestIdRef.current += 1;
    };
  }, [publicId, currentPage, debouncedSearchTerm, retryVersion]);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleRetry = () => {
    setRetryVersion((version) => version + 1);
  };

  const handleRoleChange = async (
    targetUserId: string,
    nextRole: AssignableMemberRole,
  ) => {
    setUpdatingUserId(targetUserId);

    try {
      const result = await updateCommunityMemberRole(
        publicId,
        targetUserId,
        nextRole,
      );

      if (!result.success) {
        toast.error(result.message || "Unable to update member role.");
        return;
      }

      setDirectoryData((prev) => {
        if (!prev) return prev;

        return {
          ...prev,
          members: prev.members.map((member) =>
            member.userId === targetUserId
              ? { ...member, role: nextRole }
              : member,
          ),
        };
      });

      toast.success("Member role updated.");
    } catch {
      toast.error("Unable to update member role. Please try again.");
    } finally {
      setUpdatingUserId(null);
    }
  };

  return {
    searchTerm,
    isSearching: debouncedSearchTerm.length >= MIN_SEARCH_LENGTH,
    directoryData,
    isLoading,
    error,
    updatingUserId,
    handleSearchChange,
    handlePageChange,
    handleRetry,
    handleRoleChange,
  };
};
