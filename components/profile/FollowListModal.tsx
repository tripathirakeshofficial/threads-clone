"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import type { FollowUserSummary } from "@/database/actions/follow.actions";
import { respondToFollowRequestAction } from "@/lib/actions/follow.actions";

type TabKey = "followers" | "following" | "requests";

interface FollowListModalProps {
  followersCount: number;
  followingCount: number;
  pendingRequestsCount: number;
  followers: FollowUserSummary[];
  following: FollowUserSummary[];
  pendingRequests: FollowUserSummary[];
  isOwner: boolean;
  canViewLists: boolean;
}

export default function FollowListModal({
  followersCount,
  followingCount,
  pendingRequestsCount,
  followers,
  following,
  pendingRequests,
  isOwner,
  canViewLists,
}: FollowListModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("followers");
  const [requests, setRequests] =
    useState<FollowUserSummary[]>(pendingRequests);
  const [actionError, setActionError] = useState<string | null>(null);
  const [handlingUserId, setHandlingUserId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setRequests(pendingRequests);
  }, [pendingRequests]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const openModal = (tab: TabKey) => {
    if (!canViewLists && tab !== "requests") return;
    setActiveTab(tab);
    setActionError(null);
    setIsOpen(true);
  };

  const handleRequestAction = (
    requesterId: string,
    action: "approve" | "decline",
  ) => {
    setActionError(null);
    setHandlingUserId(requesterId);

    startTransition(async () => {
      const result = await respondToFollowRequestAction(requesterId, action);

      setHandlingUserId(null);

      if (!result.success) {
        setActionError(
          result.message ?? "Unable to update follow request. Try again.",
        );
        return;
      }

      setRequests((prev) => prev.filter((item) => item._id !== requesterId));
      router.refresh();
    });
  };

  const activeList =
    activeTab === "followers"
      ? followers
      : activeTab === "following"
        ? following
        : requests;

  const emptyMessage =
    activeTab === "followers"
      ? "No followers yet."
      : activeTab === "following"
        ? "Not following anyone yet."
        : "No pending follow requests.";

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-subtle-medium text-gray-500">
        {canViewLists ? (
          <>
            <button
              type="button"
              onClick={() => openModal("followers")}
              className="cursor-pointer text-subtle-medium text-gray-500 transition-colors hover:text-light-2"
            >
              <span className="text-subtle-semibold text-light-1">
                {followersCount}
              </span>{" "}
              {followersCount === 1 ? "follower" : "followers"}
            </button>
            <span className="text-subtle-medium text-gray-500">·</span>
            <button
              type="button"
              onClick={() => openModal("following")}
              className="cursor-pointer text-subtle-medium text-gray-500 transition-colors hover:text-light-2"
            >
              <span className="text-subtle-semibold text-light-1">
                {followingCount}
              </span>{" "}
              following
            </button>
          </>
        ) : (
          <>
            <span className="text-subtle-medium text-gray-500">
              <span className="text-subtle-semibold text-light-1">
                {followersCount}
              </span>{" "}
              {followersCount === 1 ? "follower" : "followers"}
            </span>
            <span className="text-subtle-medium text-gray-500">·</span>
            <span className="text-subtle-medium text-gray-500">
              <span className="text-subtle-semibold text-light-1">
                {followingCount}
              </span>{" "}
              following
            </span>
          </>
        )}

        {isOwner && pendingRequestsCount > 0 && (
          <>
            <span className="text-subtle-medium text-gray-500">·</span>
            <button
              type="button"
              onClick={() => openModal("requests")}
              className="cursor-pointer text-subtle-semibold text-primary-500 transition-colors hover:underline"
            >
              {requests.length} pending{" "}
              {requests.length === 1 ? "request" : "requests"}
            </button>
          </>
        )}
      </div>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Follow lists"
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-dark-4 bg-dark-2 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-dark-4 px-2">
              <div className="flex flex-1 items-center">
                <button
                  type="button"
                  onClick={() => setActiveTab("followers")}
                  className={`flex-1 cursor-pointer whitespace-nowrap border-b-2 px-3 py-3.5 text-small-semibold transition-colors ${
                    activeTab === "followers"
                      ? "border-light-1 text-light-1"
                      : "border-transparent text-gray-500 hover:text-light-2"
                  }`}
                >
                  Followers ({followersCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("following")}
                  className={`flex-1 cursor-pointer whitespace-nowrap border-b-2 px-3 py-3.5 text-small-semibold transition-colors ${
                    activeTab === "following"
                      ? "border-light-1 text-light-1"
                      : "border-transparent text-gray-500 hover:text-light-2"
                  }`}
                >
                  Following ({followingCount})
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("requests")}
                    className={`flex-1 cursor-pointer whitespace-nowrap border-b-2 px-3 py-3.5 text-small-semibold transition-colors ${
                      activeTab === "requests"
                        ? "border-light-1 text-light-1"
                        : "border-transparent text-gray-500 hover:text-light-2"
                    }`}
                  >
                    Requests ({requests.length})
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close modal"
                className="ml-1 cursor-pointer rounded-lg p-2 text-small-regular text-gray-500 hover:bg-dark-3 hover:text-light-1"
              >
                ✕
              </button>
            </div>

            {actionError && (
              <p className="border-b border-dark-4 px-4 py-2 text-subtle-medium text-red-400">
                {actionError}
              </p>
            )}

            <div className="max-h-96 overflow-y-auto p-3">
              {activeList.length === 0 ? (
                <p className="py-10 text-center text-small-regular text-gray-500">
                  {emptyMessage}
                </p>
              ) : (
                <ul className="divide-y divide-dark-4">
                  {activeList.map((person) => {
                    const isBusy = isPending && handlingUserId === person._id;

                    return (
                      <li
                        key={person._id}
                        className="flex items-center justify-between gap-3 px-2 py-3"
                      >
                        <Link
                          href={`/@${person.username}`}
                          onClick={() => setIsOpen(false)}
                          className="flex min-w-0 items-center gap-3"
                        >
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-dark-4">
                            {person.image ? (
                              <Image
                                src={person.image}
                                alt={person.name}
                                fill
                                sizes="40px"
                                className="object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-small-semibold text-light-2">
                                {person.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-small-semibold text-light-1">
                              {person.name}
                            </p>
                            <p className="truncate text-subtle-medium text-gray-500">
                              @{person.username}
                            </p>
                          </div>
                        </Link>

                        {activeTab === "requests" && isOwner && (
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleRequestAction(person._id, "approve")
                              }
                              className="cursor-pointer rounded-xl bg-light-1 px-3.5 py-1.5 text-subtle-semibold text-dark-1 hover:bg-light-2 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleRequestAction(person._id, "decline")
                              }
                              className="cursor-pointer rounded-xl border border-dark-4 bg-dark-3 px-3.5 py-1.5 text-subtle-semibold text-light-2 hover:bg-dark-4 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
