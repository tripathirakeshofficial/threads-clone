"use client";

import Link from "next/link";
import { useState } from "react";

import ReplyComposer from "@/components/forms/ReplyComposer";
import ThreadCard, {
  type ThreadCardCommunity,
} from "@/components/threads/ThreadCard";
import type { ThreadCardData } from "@/lib/utils/thread.utils";

export interface ReplyTreeNode {
  card: ThreadCardData;
  depth: number;
  canModerate: boolean;
  community: ThreadCardCommunity | null;
  children: ReplyTreeNode[];
  hasMoreReplies: boolean;
}

interface ReplyTreeProps {
  nodes: ReplyTreeNode[];
  canReply: boolean;
}

interface ReplyBranchProps {
  node: ReplyTreeNode;
  canReply: boolean;
}

const ReplyBranch = ({ node, canReply }: ReplyBranchProps) => {
  const [isComposerOpen, setIsComposerOpen] = useState(false);

  const isNested = node.depth > 1;
  const childUrl = `/@${node.card.author.username}/thread/${node.card.publicId}`;

  return (
    <div className={isNested ? "ml-2 sm:ml-4" : ""}>
      <div className="border-l-2 border-dark-4 pl-2.5 transition-colors hover:border-dark-3 sm:pl-3">
        <ThreadCard
          {...node.card}
          community={node.community}
          canDelete={node.canModerate}
          latestReply={null}
          onReplyClick={
            canReply ? () => setIsComposerOpen((prev) => !prev) : undefined
          }
        />

        {isComposerOpen && canReply && (
          <div className="mt-2 mb-3 rounded-xl border border-dark-4 bg-dark-2 p-3">
            <div className="mb-2 flex items-center justify-between text-xs text-gray-400">
              <span>Replying to @{node.card.author.username}</span>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="text-gray-400 hover:text-light-1"
              >
                Cancel
              </button>
            </div>
            <ReplyComposer
              threadId={node.card.id}
              placeholder={`Reply to @${node.card.author.username}...`}
              submitLabel="Reply"
              onSuccess={() => setIsComposerOpen(false)}
            />
          </div>
        )}

        {node.children.length > 0 && (
          <div className="mt-2 flex flex-col gap-2">
            {node.children.map((child) => (
              <ReplyBranch
                key={child.card.id}
                node={child}
                canReply={canReply}
              />
            ))}
          </div>
        )}

        {node.hasMoreReplies && (
          <div className="mt-2 pb-2">
            <Link
              href={childUrl}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-500 hover:underline"
            >
              Continue this thread ({node.card.replyCount}{" "}
              {node.card.replyCount === 1 ? "reply" : "replies"}) →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

const ReplyTree = ({ nodes, canReply }: ReplyTreeProps) => {
  return (
    <div className="flex flex-col gap-3">
      {nodes.map((node) => (
        <ReplyBranch key={node.card.id} node={node} canReply={canReply} />
      ))}
    </div>
  );
};

export default ReplyTree;
