import { auth } from "@clerk/nextjs/server";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import ThreadComposer from "@/components/forms/ThreadComposer";
import EditProfileModal from "@/components/profile/EditProfileModal";
import FollowButton from "@/components/profile/FollowButton";
import FollowListModal from "@/components/profile/FollowListModal";
import MessageButton from "@/components/profile/MessageButton";
import ThreadCard from "@/components/threads/ThreadCard";
import {
  getFollowersList,
  getFollowingList,
  getFollowState,
  getPendingFollowRequests,
} from "@/database/actions/follow.actions";
import { getUserRepostRecords } from "@/database/actions/repost.actions";
import {
  getThreadsByIds,
  getUserThreadCount,
  getUserThreads,
} from "@/database/actions/thread.actions";
import {
  getUserByClerkId,
  getUserByUsername,
} from "@/database/actions/user.actions";
import {
  buildThreadCardData,
  type ThreadCardData,
} from "@/lib/utils/thread.utils";

interface ProfilePageProps {
  params: Promise<{
    username: string;
  }>;
  searchParams?: Promise<{
    tab?: string;
  }>;
}

export default async function ProfilePage({
  params,
  searchParams,
}: ProfilePageProps) {
  const { username: usernameParam } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const activeTab =
    resolvedSearchParams?.tab === "reposts" ? "reposts" : "threads";

  // Decode the URL parameter before validating the public username.
  let decodedUsername: string;

  try {
    decodedUsername = decodeURIComponent(usernameParam);
  } catch {
    notFound();
  }

  if (!/^@[a-zA-Z0-9_]{3,30}$/.test(decodedUsername)) {
    notFound();
  }

  const username = decodedUsername.slice(1).toLowerCase();

  // Find the profile using its public username.
  const profile = await getUserByUsername(username);

  if (!profile) {
    notFound();
  }

  // Resolve the optional viewer through their authenticated Clerk identity.
  const { userId } = await auth();
  const viewer = userId ? await getUserByClerkId(userId) : null;

  const profileId = String(profile._id);
  const viewerId = viewer ? String(viewer._id) : null;

  // Compare database user IDs to determine profile ownership.
  const isOwner = Boolean(viewerId && viewerId === profileId);
  const isPrivate = Boolean(profile.isPrivate);

  const followState = await getFollowState(viewerId, profileId);

  // Only the owner or approved followers can view content on a private account.
  const canViewContent =
    !isPrivate || isOwner || followState.status === "active";

  // Fetch threads or reposts and follow lists only when the viewer has access.
  const [
    threads,
    repostRecords,
    threadCount,
    followers,
    following,
    pendingRequests,
  ] = await Promise.all([
    canViewContent && activeTab === "threads"
      ? getUserThreads(profile._id)
      : Promise.resolve([]),
    canViewContent && activeTab === "reposts"
      ? getUserRepostRecords(profile._id, 1, 20)
      : Promise.resolve({ items: [], isNext: false }),
    getUserThreadCount(profile._id),
    canViewContent ? getFollowersList(profileId) : Promise.resolve([]),
    canViewContent ? getFollowingList(profileId) : Promise.resolve([]),
    isOwner ? getPendingFollowRequests(profileId) : Promise.resolve([]),
  ]);

  let profileThreads: ThreadCardData[] = [];

  if (canViewContent) {
    if (activeTab === "threads") {
      profileThreads = await buildThreadCardData(threads, viewer?._id ?? null);
    } else if (repostRecords.items.length > 0) {
      const repostedThreads = await getThreadsByIds(
        repostRecords.items.map((item) => item.threadId),
      );
      const threadMap = new Map(
        repostedThreads.map((thread) => [String(thread._id), thread]),
      );

      // Preserve repost order and skip threads whose author later became private.
      const orderedThreads = repostRecords.items
        .map((record) => ({
          record,
          thread: threadMap.get(String(record.threadId)),
        }))
        .filter(
          (
            entry,
          ): entry is {
            record: (typeof repostRecords.items)[number];
            thread: NonNullable<(typeof repostedThreads)[number]>;
          } =>
            Boolean(
              entry.thread &&
              entry.thread.author &&
              !entry.thread.author.isPrivate,
            ),
        );

      const cards = await buildThreadCardData(
        orderedThreads.map((entry) => entry.thread),
        viewer?._id ?? null,
      );

      const repostedAtMap = new Map(
        orderedThreads.map((entry) => [
          String(entry.thread._id),
          entry.record.createdAt,
        ]),
      );

      profileThreads = cards.map((card) => ({
        ...card,
        repostedBy: {
          name: profile.name,
          username: profile.username,
          repostedAt: repostedAtMap.get(card.id) ?? card.createdAt,
        },
      }));
    }
  }

  const avatar = profile.image || "/assets/profile.svg";
  const baseProfileUrl = `/@${profile.username}`;

  return (
    <section className="flex flex-col">
      {/* Profile Header (Threads layout: info left, avatar right) */}
      <div className="flex flex-col gap-4 pb-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-0.5 pt-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-heading2-bold text-light-1">
                {profile.name}
              </h1>
              {isPrivate && (
                <span
                  title="Private account"
                  aria-label="Private account"
                  className="inline-flex items-center gap-1 rounded-full border border-dark-4 bg-dark-3 px-2.5 py-0.5 text-subtle-medium text-light-3"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  Private
                </span>
              )}
            </div>

            <p className="text-small-regular text-gray-500">
              @{profile.username}
            </p>
          </div>

          <Image
            src={avatar}
            alt={`${profile.name}'s profile picture`}
            width={84}
            height={84}
            className="size-20 shrink-0 rounded-full border border-dark-4 object-cover"
            priority
          />
        </div>

        {profile.bio && (
          <p className="whitespace-pre-wrap text-base-regular text-light-2">
            {profile.bio}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-subtle-medium text-gray-500">
          <FollowListModal
            followersCount={followState.followersCount}
            followingCount={followState.followingCount}
            pendingRequestsCount={followState.pendingRequestsCount}
            followers={followers}
            following={following}
            pendingRequests={pendingRequests}
            isOwner={isOwner}
            canViewLists={canViewContent}
          />
          <span className="text-subtle-medium text-gray-500">·</span>
          <span className="text-subtle-medium text-gray-500">
            <span className="text-subtle-semibold text-light-1">
              {threadCount}
            </span>{" "}
            {threadCount === 1 ? "thread" : "threads"}
          </span>
        </div>

        {/* Full-width action button row */}
        <div className="pt-1">
          {isOwner ? (
            <div className="grid grid-cols-2 gap-2.5">
              <EditProfileModal
                user={{
                  name: profile.name,
                  username: profile.username,
                  bio: profile.bio || "",
                  image: profile.image || "",
                }}
              />
              <Link
                href="/settings"
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-dark-4 bg-dark-3 px-4 text-small-semibold text-light-1 transition-colors hover:bg-dark-4"
              >
                Account settings
              </Link>
            </div>
          ) : (
            <div
              className={`grid gap-2.5 ${
                viewer ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              <FollowButton
                targetUserId={profileId}
                initialStatus={followState.status}
                isAuthenticated={Boolean(viewer)}
                fullWidth
              />
              {viewer && (
                <MessageButton
                  targetUserId={profileId}
                  className="h-10 w-full rounded-xl border-dark-4 bg-dark-3 text-small-semibold text-light-1 hover:bg-dark-4"
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Threads-style underline tab bar */}
      <div className="flex border-b border-dark-4" role="tablist">
        <Link
          href={baseProfileUrl}
          role="tab"
          aria-selected={activeTab === "threads"}
          className={`flex-1 py-3 text-center text-small-semibold transition-colors ${
            activeTab === "threads"
              ? "border-b-2 border-light-1 text-light-1"
              : "text-gray-500 hover:text-light-2"
          }`}
        >
          Threads
        </Link>
        <Link
          href={`${baseProfileUrl}?tab=reposts`}
          role="tab"
          aria-selected={activeTab === "reposts"}
          className={`flex-1 py-3 text-center text-small-semibold transition-colors ${
            activeTab === "reposts"
              ? "border-b-2 border-light-1 text-light-1"
              : "text-gray-500 hover:text-light-2"
          }`}
        >
          Reposts
        </Link>
      </div>

      {isOwner && activeTab === "threads" && (
        <div className="border-b border-dark-4 py-5">
          <ThreadComposer />
        </div>
      )}

      <div className="mt-1 flex flex-col">
        {!canViewContent ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dark-4 bg-dark-2/60 px-6 py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-dark-4 bg-dark-3 text-light-2">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <p className="text-base-semibold text-light-1">
              This profile is private
            </p>
            <p className="mt-1 max-w-xs text-small-regular text-gray-500">
              {followState.status === "pending"
                ? "Your follow request is pending approval."
                : "Follow this account to see their threads."}
            </p>
          </div>
        ) : profileThreads.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <p className="text-small-regular text-neutral-500">
              {activeTab === "reposts"
                ? isOwner
                  ? "You haven't reposted any threads yet."
                  : "No reposts yet."
                : isOwner
                  ? "You haven't posted any threads yet."
                  : "No threads yet."}
            </p>
          </div>
        ) : (
          profileThreads.map((thread) => (
            <ThreadCard key={`${activeTab}-${thread.id}`} {...thread} />
          ))
        )}
      </div>
    </section>
  );
}
