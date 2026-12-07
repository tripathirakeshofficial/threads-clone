"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import SearchInput from "@/components/search/SearchInput";
import SearchPagination from "@/components/search/SearchPagination";
import { Button } from "@/components/ui/button";
import { fetchCommunityMemberDirectory } from "@/lib/actions/community-member-directory.actions";

type MemberRole = "owner" | "admin" | "moderator" | "member";

interface CommunityDirectoryMember {
  userId: string;
  name: string;
  username: string;
  image: string;
  bio: string;
  role: MemberRole;
  joinedAt: string | null;
}

interface CommunityDirectoryData {
  members: CommunityDirectoryMember[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface CommunityMemberDirectoryProps {
  publicId: string;
}

const MIN_SEARCH_LENGTH = 3;
const MAX_SEARCH_LENGTH = 100;
const PAGE_LIMIT = 12;

const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  moderator: "Moderator",
  member: "Member",
};

const CommunityMemberDirectory = ({
  publicId,
}: CommunityMemberDirectoryProps) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [retryVersion, setRetryVersion] = useState(0);

  const [directoryData, setDirectoryData] =
    useState<CommunityDirectoryData | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const requestId = useRef(0);

  const normalizedSearchTerm = searchTerm.trim();

  useEffect(() => {
    const currentRequestId = ++requestId.current;

    const loadMembers = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await fetchCommunityMemberDirectory(
          publicId,
          currentPage,
          PAGE_LIMIT,
          normalizedSearchTerm,
        );

        if (currentRequestId !== requestId.current) {
          return;
        }

        if (!result.success || !result.data) {
          setDirectoryData(null);
          setError(result.message || "Unable to retrieve Community members.");
          return;
        }

        setDirectoryData(result.data as CommunityDirectoryData);

        if (result.data.page !== currentPage) {
          setCurrentPage(result.data.page);
        }
      } catch {
        if (currentRequestId !== requestId.current) {
          return;
        }

        setDirectoryData(null);
        setError("Something went wrong. Please try again.");
      } finally {
        if (currentRequestId === requestId.current) {
          setIsLoading(false);
        }
      }
    };

    const timeoutId = setTimeout(() => {
      void loadMembers();
    }, 300);

    return () => {
      clearTimeout(timeoutId);
      requestId.current += 1;
    };
  }, [publicId, currentPage, normalizedSearchTerm, retryVersion]);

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

  const canSearch = normalizedSearchTerm.length >= MIN_SEARCH_LENGTH;

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-light-1">
          Community Members
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Discover the people who are part of this Community.
        </p>
      </div>

      <SearchInput
        value={searchTerm}
        minLength={MIN_SEARCH_LENGTH}
        maxLength={MAX_SEARCH_LENGTH}
        onChange={handleSearchChange}
        onSubmit={() => setCurrentPage(1)}
      />

      <div aria-live="polite" aria-busy={isLoading}>
        {isLoading ? (
          <p className="py-12 text-center text-sm text-gray-500">
            Loading members...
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
        ) : directoryData ? (
          <div className="flex flex-col gap-5">
            {directoryData.members.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {directoryData.members.map((member) => (
                  <Link
                    key={member.userId}
                    href={`/@${member.username}`}
                    className="flex min-w-0 items-start gap-3 rounded-xl border border-dark-4 bg-dark-2 p-4 transition-colors hover:bg-dark-3"
                  >
                    <div className="relative size-12 shrink-0 overflow-hidden rounded-full bg-dark-3">
                      <Image
                        src={member.image || "/assets/profile.svg"}
                        alt={`${member.name}'s profile`}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-light-1">
                          {member.name}
                        </span>

                        <span className="rounded-full border border-dark-4 bg-dark-3 px-2 py-0.5 text-xs text-gray-400">
                          {ROLE_LABELS[member.role]}
                        </span>
                      </div>

                      <span className="truncate text-xs text-gray-500">
                        @{member.username}
                      </span>

                      {member.bio && (
                        <p className="mt-1 line-clamp-2 text-sm leading-5 text-gray-400">
                          {member.bio}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-light-1">
                  {canSearch ? "No members found." : "No members to display."}
                </p>

                <p className="mt-2 text-sm text-gray-500">
                  {canSearch
                    ? "Try a different search term."
                    : "Community members will appear here."}
                </p>
              </div>
            )}

            <SearchPagination
              currentPage={directoryData.page}
              totalPages={directoryData.totalPages}
              isLoading={isLoading}
              onPageChange={handlePageChange}
            />

            {directoryData.total > 0 && (
              <p className="text-center text-xs text-gray-500">
                {directoryData.total}{" "}
                {directoryData.total === 1 ? "member" : "members"} found
              </p>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
};

export default CommunityMemberDirectory;
