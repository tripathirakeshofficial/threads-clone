import { Types } from "mongoose";
import { notFound } from "next/navigation";

import CommunityHeader from "@/components/communities/CommunityHeader";
import CommunityMemberDirectory from "@/components/communities/CommunityMemberDirectory";
import CommunityTabs from "@/components/communities/CommunityTabs";
import ThreadComposer from "@/components/forms/ThreadComposer";
import ThreadCard from "@/components/threads/ThreadCard";
import { getActiveCommunityMembership } from "@/database/actions/community-membership.actions";
import { getCommunityThreads } from "@/database/actions/thread.actions";
import { fetchCommunityByPublicId } from "@/lib/actions/community.actions";
import { getAuthenticatedDatabaseUser } from "@/lib/actions/community.helpers";
import { buildThreadCardData } from "@/lib/utils/thread.utils";

interface CommunityDetailPageProps {
  params: Promise<{
    publicId: string;
  }>;
  searchParams: Promise<{
    tab?: string;
  }>;
}

const CommunityDetailPage = async ({
  params,
  searchParams,
}: CommunityDetailPageProps) => {
  const [{ publicId }, { tab }] = await Promise.all([params, searchParams]);
  const activeTab = tab ?? "threads";

  const result = await fetchCommunityByPublicId(publicId);

  if (!result.success || !result.data) {
    notFound();
  }

  const community = result.data as {
    _id: string;
    publicId: string;
    name: string;
    description?: string;
    image?: string;
    rules?: string[];
    visibility: "public" | "private";
    memberCount: number;
    ownerId: {
      _id?: string;
      name?: string;
      username?: string;
      image?: string;
    } | null;
  };

  let isActiveMember = false;
  let canModerate = false;
  let canViewThreads = community.visibility === "public";
  let communityThreads: Awaited<ReturnType<typeof buildThreadCardData>> = [];

  if (activeTab === "threads") {
    const currentUser = await getAuthenticatedDatabaseUser();

    if (currentUser) {
      const isOwner = Boolean(
        community.ownerId?._id &&
        String(community.ownerId._id) === String(currentUser._id),
      );

      const membership = isOwner
        ? null
        : await getActiveCommunityMembership(
            new Types.ObjectId(community._id),
            currentUser._id,
          );

      isActiveMember = isOwner || Boolean(membership);
      canModerate =
        isOwner ||
        membership?.role === "admin" ||
        membership?.role === "moderator";
      canViewThreads = community.visibility === "public" || isActiveMember;

      if (canViewThreads) {
        const rawThreads = await getCommunityThreads(
          new Types.ObjectId(community._id),
        );
        communityThreads = await buildThreadCardData(
          rawThreads,
          currentUser._id,
        );
      }
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <CommunityHeader community={community} />

      <CommunityTabs />

      {activeTab === "threads" && (
        <div className="flex flex-col gap-5">
          {!canViewThreads ? (
            <div className="rounded-2xl border border-dark-4 bg-dark-2 p-6 text-center">
              <p className="text-base font-semibold text-light-1">
                Private Community
              </p>
              <p className="mt-1 text-sm text-gray-400">
                Join this community to view and participate in threads.
              </p>
            </div>
          ) : (
            <>
              {isActiveMember && (
                <div className="rounded-2xl border border-dark-4 bg-dark-2 p-5">
                  <ThreadComposer
                    communityId={community._id}
                    placeholder={`Share something with ${community.name}...`}
                  />
                </div>
              )}

              <div className="flex flex-col">
                {communityThreads.length === 0 ? (
                  <p className="no-result">
                    {isActiveMember
                      ? "No threads yet. Be the first to post in this community!"
                      : "No threads in this community yet."}
                  </p>
                ) : (
                  communityThreads.map((thread) => (
                    <ThreadCard
                      key={thread.id}
                      {...thread}
                      canDelete={canModerate}
                    />
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === "members" && (
        <CommunityMemberDirectory publicId={community.publicId} />
      )}

      {activeTab === "about" && (
        <section className="flex flex-col gap-6 rounded-2xl border border-dark-4 bg-dark-2 p-5 sm:p-8">
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-light-1">
              About this Community
            </h2>

            <p className="text-sm leading-6 text-light-2">
              {community.description || "No description has been added yet."}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-light-1">
              Community Rules
            </h2>

            {community.rules && community.rules.length > 0 ? (
              <ol className="flex list-inside list-decimal flex-col gap-3">
                {community.rules.map((rule, index) => (
                  <li
                    key={`${index}-${rule}`}
                    className="text-sm leading-6 text-light-2"
                  >
                    {rule}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-gray-400">
                No Community rules have been added yet.
              </p>
            )}
          </div>
        </section>
      )}
    </section>
  );
};

export default CommunityDetailPage;
