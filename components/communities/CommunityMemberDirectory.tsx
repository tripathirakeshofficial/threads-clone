"use client";

import Image from "next/image";
import Link from "next/link";

import SearchInput from "@/components/search/SearchInput";
import SearchPagination from "@/components/search/SearchPagination";
import { Button } from "@/components/ui/button";
import {
  type AssignableMemberRole,
  MAX_SEARCH_LENGTH,
  type MemberRole,
  MIN_SEARCH_LENGTH,
  useCommunityMemberDirectory,
} from "@/hooks/useCommunityMemberDirectory";

interface CommunityMemberDirectoryProps {
  publicId: string;
}

const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  moderator: "Moderator",
  member: "Member",
};

const ASSIGNABLE_ROLE_OPTIONS: {
  value: AssignableMemberRole;
  label: string;
}[] = [
  { value: "admin", label: "Admin" },
  { value: "moderator", label: "Moderator" },
  { value: "member", label: "Member" },
];

const CommunityMemberDirectory = ({
  publicId,
}: CommunityMemberDirectoryProps) => {
  const {
    searchTerm,
    isSearching,
    directoryData,
    isLoading,
    error,
    updatingUserId,
    handleSearchChange,
    handlePageChange,
    handleRetry,
    handleRoleChange,
  } = useCommunityMemberDirectory(publicId);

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
        onSubmit={() => handlePageChange(1)}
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
                {directoryData.members.map((member) => {
                  const canEditMemberRole =
                    Boolean(directoryData.canManageRoles) &&
                    member.role !== "owner" &&
                    member.userId !== directoryData.currentUserId;

                  return (
                    <div
                      key={member.userId}
                      className="flex min-w-0 flex-col gap-3 rounded-xl border border-dark-4 bg-dark-2 p-4"
                    >
                      <Link
                        href={`/@${member.username}`}
                        className="flex min-w-0 items-start gap-3 transition-opacity hover:opacity-90"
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

                      {canEditMemberRole && (
                        <div className="flex items-center justify-between gap-2 border-t border-dark-4 pt-3">
                          <label
                            htmlFor={`role-${member.userId}`}
                            className="text-xs text-gray-400"
                          >
                            Role
                          </label>

                          <select
                            id={`role-${member.userId}`}
                            aria-label={`Change role for ${member.name}`}
                            value={member.role}
                            disabled={updatingUserId === member.userId}
                            onChange={(event) =>
                              void handleRoleChange(
                                member.userId,
                                event.target.value as AssignableMemberRole,
                              )
                            }
                            className="rounded-lg border border-dark-4 bg-dark-3 px-2.5 py-1 text-xs text-light-1 focus:border-primary-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {ASSIGNABLE_ROLE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-light-1">
                  {isSearching ? "No members found." : "No members to display."}
                </p>

                <p className="mt-2 text-sm text-gray-500">
                  {isSearching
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
