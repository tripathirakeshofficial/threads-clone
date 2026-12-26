import { currentUser } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import ReplyComposer from "@/components/forms/ReplyComposer";
import ReplyTree, { type ReplyTreeNode } from "@/components/threads/ReplyTree";
import ThreadCard from "@/components/threads/ThreadCard";
import { getActiveCommunityMembership } from "@/database/actions/community-membership.actions";
import { getCommunityById } from "@/database/actions/community.actions";
import {
  getThreadAncestors,
  getThreadByPublicIdAnyDepth,
  getThreadRepliesByParentIds,
  type ThreadRecord,
} from "@/database/actions/thread.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import {
  buildThreadCardData,
  type ThreadCardData,
} from "@/lib/utils/thread.utils";

interface ThreadDetailsProps {
  username: string;
  publicId: string;
}

const MAX_INLINE_REPLY_DEPTH = 4;

const hydrateReplyTree = async (
  rootThreadId: string,
  userId: Parameters<typeof buildThreadCardData>[1],
  canModerate: boolean,
  communityBadge: { publicId: string; name: string } | null,
): Promise<ReplyTreeNode[]> => {
  if (!Types.ObjectId.isValid(rootThreadId)) {
    return [];
  }

  const rootObjectId = new Types.ObjectId(rootThreadId);
  const repliesByParent = new Map<string, ThreadRecord[]>();
  const allReplies: ThreadRecord[] = [];
  let frontierIds: Types.ObjectId[] = [rootObjectId];

  for (let depth = 1; depth <= MAX_INLINE_REPLY_DEPTH; depth++) {
    if (frontierIds.length === 0) {
      break;
    }

    const grouped = await getThreadRepliesByParentIds(frontierIds);
    const nextFrontierIds: Types.ObjectId[] = [];

    for (const parentId of frontierIds) {
      const key = String(parentId);
      const children = grouped[key] ?? [];
      repliesByParent.set(key, children);

      for (const child of children) {
        allReplies.push(child);
        if (depth < MAX_INLINE_REPLY_DEPTH) {
          nextFrontierIds.push(child._id);
        }
      }
    }

    frontierIds = nextFrontierIds;
  }

  if (allReplies.length === 0) {
    return [];
  }

  const cardDataList = await buildThreadCardData(allReplies, userId);
  const cardById = new Map<string, ThreadCardData>(
    cardDataList.map((item) => [item.id, item]),
  );

  const buildNodes = (parentId: string, depth: number): ReplyTreeNode[] => {
    const replies = repliesByParent.get(parentId) ?? [];
    const nodes: ReplyTreeNode[] = [];

    for (const reply of replies) {
      const id = String(reply._id);
      const card = cardById.get(id);

      if (!card) {
        continue;
      }

      const children =
        depth < MAX_INLINE_REPLY_DEPTH ? buildNodes(id, depth + 1) : [];
      const hasMoreReplies =
        depth >= MAX_INLINE_REPLY_DEPTH && card.replyCount > 0;

      nodes.push({
        card,
        depth,
        canModerate,
        community: communityBadge,
        children,
        hasMoreReplies,
      });
    }

    return nodes;
  };

  return buildNodes(rootThreadId, 1);
};

const ThreadDetails = async ({
  username: usernameParam,
  publicId,
}: ThreadDetailsProps) => {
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

  const thread = await getThreadByPublicIdAnyDepth(publicId, username);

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

  const [ancestors, [originalThread], replyTree] = await Promise.all([
    getThreadAncestors(thread.parentId ?? null),
    buildThreadCardData([thread], user._id),
    hydrateReplyTree(threadId, user._id, canModerate, communityBadge),
  ]);

  if (!originalThread) {
    notFound();
  }

  const rootAncestor = ancestors.find((item) => !item.isMissing && item.author);
  const immediateParent =
    ancestors.length > 0 ? ancestors[ancestors.length - 1] : null;
  const showRootLink =
    rootAncestor &&
    rootAncestor.author &&
    (!immediateParent || immediateParent.id !== rootAncestor.id);

  return (
    <section>
      <h1 className="head-text text-left">Thread</h1>

      {ancestors.length > 0 && (
        <nav
          aria-label="Thread ancestors"
          className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-dark-4 bg-dark-2 px-3.5 py-2 text-xs text-gray-400"
        >
          {showRootLink && rootAncestor.author && (
            <Link
              href={`/@${rootAncestor.author.username}/thread/${rootAncestor.publicId}`}
              className="font-medium text-light-2 transition hover:text-primary-500 hover:underline"
            >
              ← Root thread (@{rootAncestor.author.username})
            </Link>
          )}

          {immediateParent && (
            <>
              {showRootLink && <span>·</span>}
              {immediateParent.isMissing || !immediateParent.author ? (
                <span className="italic text-gray-500">
                  Parent reply unavailable
                </span>
              ) : (
                <Link
                  href={`/@${immediateParent.author.username}/thread/${immediateParent.publicId}`}
                  className="transition hover:text-light-1 hover:underline"
                >
                  Replying to @{immediateParent.author.username}
                </Link>
              )}
            </>
          )}
        </nav>
      )}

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
            Replies ({originalThread.replyCount})
          </h2>

          {replyTree.length === 0 ? (
            <p className="no-result mt-6">No replies yet.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-3">
              <ReplyTree nodes={replyTree} canReply={canReply} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default ThreadDetails;
