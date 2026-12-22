import { currentUser } from "@clerk/nextjs/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import ReplyComposer from "@/components/forms/ReplyComposer";
import ThreadCard from "@/components/threads/ThreadCard";
import { getActiveCommunityMembership } from "@/database/actions/community-membership.actions";
import { getCommunityById } from "@/database/actions/community.actions";
import {
  getThreadByPublicId,
  getThreadReplies,
} from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { buildThreadCardData } from "@/lib/utils/thread.utils";

interface ThreadDetailsProps {
  username: string;
  publicId: string;
}

export default async function ThreadDetails({
  username: usernameParam,
  publicId,
}: ThreadDetailsProps) {
  if (
    !/^[a-zA-Z0-9_]{3,30}$/.test(usernameParam) ||
    !/^[A-Za-z0-9_-]{16}$/.test(publicId)
  ) {
    notFound();
  }

  const username = usernameParam.toLowerCase();

  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(clerkUser.id);

  if (!user) {
    redirect("/onboarding");
  }

  const thread = await getThreadByPublicId(publicId, username);

  if (!thread || !thread.author) {
    notFound();
  }

  let communityBadge: { publicId: string; name: string } | null = null;
  let canReply = true;
  let canModerate = false;

  if (thread.communityId) {
    const community = await getCommunityById(thread.communityId);

    if (!community) {
      notFound();
    }

    const isOwner = Boolean(
      community.ownerId && String(community.ownerId._id) === String(user._id),
    );

    const membership = isOwner
      ? null
      : await getActiveCommunityMembership(community._id, user._id);

    const isActiveMember = isOwner || Boolean(membership);

    if (community.visibility === "private" && !isActiveMember) {
      return (
        <section>
          <h1 className="head-text text-left">Thread</h1>

          <div className="mt-6 rounded-2xl border border-dark-4 bg-dark-2 p-6 text-center">
            <p className="text-base font-semibold text-light-1">
              Private Community Thread
            </p>
            <p className="mt-1 text-sm text-gray-400">
              Join{" "}
              <Link
                href={`/communities/${community.publicId}`}
                className="text-primary-500 hover:underline"
              >
                {community.name}
              </Link>{" "}
              to view this thread and its replies.
            </p>
          </div>
        </section>
      );
    }

    communityBadge = {
      publicId: community.publicId,
      name: community.name,
    };
    canReply = isActiveMember;
    canModerate =
      isOwner ||
      membership?.role === "admin" ||
      membership?.role === "moderator";
  }

  const threadId = thread._id.toString();
  const replies = await getThreadReplies(threadId);

  const [originalThread, ...replyThreads] = await buildThreadCardData(
    [thread, ...replies],
    user._id,
  );

  return (
    <section>
      <h1 className="head-text text-left">Thread</h1>

      <div className="mt-1 flex flex-col">
        <ThreadCard
          {...originalThread}
          community={communityBadge}
          canDelete={canModerate}
          latestReply={null}
        />

        <div className="mt-6 border-b border-dark-4 pb-6">
          {canReply ? (
            <ReplyComposer threadId={threadId} />
          ) : (
            <p className="text-sm text-gray-400">
              Join{" "}
              <Link
                href={`/communities/${communityBadge?.publicId}`}
                className="text-primary-500 hover:underline"
              >
                {communityBadge?.name}
              </Link>{" "}
              to reply to this thread.
            </p>
          )}
        </div>

        <div className="mt-6">
          <h2 className="text-heading3-bold text-light-1">
            Replies ({replyThreads.length})
          </h2>

          {replyThreads.length === 0 ? (
            <p className="no-result mt-6">No replies yet.</p>
          ) : (
            <div className="mt-2 flex flex-col">
              {replyThreads.map((reply) => (
                <ThreadCard key={reply.id} {...reply} canDelete={canModerate} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
