"use client";

import { useState } from "react";

import CreateThreadModal, {
  type JoinedCommunityOption,
} from "@/components/shared/CreateThreadModal";

interface HomeComposerTriggerProps {
  authorId: string;
  authorUsername: string;
  authorImage: string;
  joinedCommunities?: JoinedCommunityOption[];
}

const HomeComposerTrigger = ({
  authorId,
  authorUsername,
  authorImage,
  joinedCommunities = [],
}: HomeComposerTriggerProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Start a thread"
        className="flex w-full cursor-pointer items-center gap-3 border-b border-dark-4 py-4 text-left transition-colors hover:bg-dark-2/40"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={authorImage || "/assets/profile.svg"}
          alt={authorUsername}
          className="size-10 shrink-0 rounded-full border border-dark-4 object-cover"
        />

        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-small-semibold text-light-1">
            @{authorUsername}
          </span>
          <span className="text-xs italic text-gray-500">What&apos;s new?</span>
        </div>
      </button>

      <CreateThreadModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        authorId={authorId}
        authorUsername={authorUsername}
        authorImage={authorImage}
        joinedCommunities={joinedCommunities}
      />
    </>
  );
};

export default HomeComposerTrigger;
