"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  fetchCommunityMembership,
  joinCommunity,
  leaveCommunity,
} from "@/lib/actions/community-membership.actions";

type MembershipStatus = "owner" | "active" | "pending" | "banned" | "none";

interface CommunityHeaderProps {
  community: {
    publicId: string;
    name: string;
    description?: string;
    image?: string;
    visibility: "public" | "private";
    memberCount: number;
    ownerId: {
      name?: string;
      username?: string;
      image?: string;
    } | null;
  };
}

const CommunityHeader = ({ community }: CommunityHeaderProps) => {
  const [membershipStatus, setMembershipStatus] =
    useState<MembershipStatus>("none");
  const [membershipRole, setMembershipRole] = useState<string | null>(null);
  const [memberCount, setMemberCount] = useState(community.memberCount);

  const [isLoading, setIsLoading] = useState(true);
  const [isJoining, setIsJoining] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isLeaveDialogOpen, setIsLeaveDialogOpen] = useState(false);

  const [membershipError, setMembershipError] = useState(false);

  const loadMembership = useCallback(async () => {
    setIsLoading(true);
    setMembershipError(false);

    const result = await fetchCommunityMembership(community.publicId);

    if (!result.success || !result.data) {
      setMembershipError(true);
      setIsLoading(false);
      return;
    }

    setMembershipStatus(result.data.status as MembershipStatus);
    setMembershipRole(result.data.role);
    setIsLoading(false);
  }, [community.publicId]);

  useEffect(() => {
    void loadMembership();
  }, [loadMembership]);

  const handleJoin = async () => {
    if (isJoining) {
      return;
    }

    setIsJoining(true);

    const result = await joinCommunity(community.publicId);

    if (!result.success || !result.data) {
      toast.error(result.message);
      setIsJoining(false);
      return;
    }

    setMembershipStatus(result.data.status as MembershipStatus);
    setMembershipRole(result.data.status === "owner" ? "owner" : "member");

    if (result.data.status === "active") {
      setMemberCount((count) => count + 1);
    }

    toast.success(result.message);
    setIsJoining(false);
  };

  const handleLeave = async () => {
    if (isLeaving || membershipStatus !== "active") {
      return;
    }

    setIsLeaving(true);

    try {
      const result = await leaveCommunity(community.publicId);

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      setMembershipStatus("none");
      setMembershipRole(null);
      setMemberCount((count) => Math.max(0, count - 1));
      setIsLeaveDialogOpen(false);

      toast.success(result.message);
    } catch {
      toast.error("Unable to leave this Community. Please try again.");
    } finally {
      setIsLeaving(false);
    }
  };

  const getMembershipLabel = () => {
    if (isLoading) return "Checking membership...";
    if (membershipError) return "Unable to load membership";
    if (membershipStatus === "owner") return "Owner";
    if (membershipStatus === "active") return "Joined";
    if (membershipStatus === "pending") return "Request pending";
    if (membershipStatus === "banned") return "Restricted";

    return community.visibility === "private"
      ? "Request to Join"
      : "Join Community";
  };

  const canJoin = !isLoading && !membershipError && membershipStatus === "none";

  const isUnavailable =
    isLoading || isJoining || membershipError || membershipStatus !== "none";

  const canLeave =
    !isLoading && !membershipError && membershipStatus === "active";

  const canEdit =
    membershipStatus === "owner" ||
    (membershipStatus === "active" && membershipRole === "admin");

  const canManageRequests = canEdit;

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-dark-4 bg-dark-2">
        <div className="relative h-44 w-full bg-linear-to-r from-purple-900 to-indigo-900 sm:h-56">
          {community.image && (
            <>
              <Image
                src={community.image}
                alt={`${community.name} banner`}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 896px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/20 to-black/10" />
            </>
          )}

          <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3 sm:left-8 sm:right-8">
            <h1 className="text-2xl font-bold text-white drop-shadow-sm sm:text-3xl">
              {community.name}
            </h1>

            <span className="shrink-0 rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
              {community.visibility === "private" ? "Private" : "Public"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-5 sm:p-8">
          {community.description && (
            <p className="text-base-regular leading-6 text-light-2">
              {community.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-light-1">
              {memberCount.toLocaleString("en-IN")}{" "}
              {memberCount === 1 ? "member" : "members"}
            </span>

            <span className="size-1 rounded-full bg-gray-500" />

            <span className="text-sm text-gray-400">
              {community.visibility === "private"
                ? "Membership by approval"
                : "Open to everyone"}
            </span>
          </div>

          <div className="flex flex-col gap-3 border-t border-dark-4 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-dark-3">
                {community.ownerId?.image ? (
                  <Image
                    src={community.ownerId.image}
                    alt=""
                    fill
                    sizes="40px"
                    className="object-cover"
                  />
                ) : (
                  <span className="text-sm font-semibold text-light-2">
                    {(community.ownerId?.name ?? "C").charAt(0).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="flex min-w-0 flex-col">
                <span className="text-xs text-gray-400">Created by</span>

                <span className="text-sm font-semibold text-light-1">
                  {community.ownerId?.name ?? "Community owner"}
                </span>

                {community.ownerId?.username && (
                  <span className="text-xs text-gray-400">
                    @{community.ownerId.username}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManageRequests && !membershipError && !isLoading && (
                <Link
                  href={`/communities/${community.publicId}/requests`}
                  className="rounded-full border border-dark-4 bg-dark-3 px-5 py-2.5 text-sm font-semibold text-light-1 transition-colors hover:bg-dark-4"
                >
                  Manage Requests
                </Link>
              )}

              {canEdit && !membershipError && !isLoading && (
                <Link
                  href={`/communities/${community.publicId}/edit`}
                  className="rounded-full border border-dark-4 bg-dark-3 px-5 py-2.5 text-sm font-semibold text-light-1 transition-colors hover:bg-dark-4"
                >
                  Edit Community
                </Link>
              )}

              {canLeave ? (
                <button
                  type="button"
                  onClick={() => setIsLeaveDialogOpen(true)}
                  disabled={isLeaving}
                  className="rounded-full border border-red-500/50 bg-dark-3 px-5 py-2.5 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Leave Community
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleJoin}
                  disabled={!canJoin || isUnavailable}
                  aria-label={getMembershipLabel()}
                  className={`rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
                    canJoin
                      ? "bg-primary-500 text-white hover:bg-primary-600"
                      : "cursor-not-allowed border border-dark-4 bg-dark-3 text-light-2"
                  }`}
                >
                  {isJoining ? "Please wait..." : getMembershipLabel()}
                </button>
              )}
            </div>
          </div>

          {membershipError && (
            <button
              type="button"
              onClick={() => void loadMembership()}
              className="self-start text-xs font-medium text-primary-500 hover:underline"
            >
              Try again
            </button>
          )}
        </div>
      </section>

      <AlertDialog
        open={isLeaveDialogOpen}
        onOpenChange={(open) => {
          if (!isLeaving) {
            setIsLeaveDialogOpen(open);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave this Community?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to leave {community.name}? You will lose
              access to its private content. You can request to join again if
              the Community is private.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLeaving}>Cancel</AlertDialogCancel>

            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleLeave();
              }}
              disabled={isLeaving}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {isLeaving ? "Leaving..." : "Leave Community"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default CommunityHeader;
