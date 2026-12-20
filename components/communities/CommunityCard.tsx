"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

interface CommunityCardProps {
  community: {
    publicId: string;
    name: string;
    description: string;
    image: string;
    visibility: "public" | "private";
    memberCount: number;
    ownerId: {
      name: string;
      username: string;
      image: string;
    };
  };
}

const FALLBACK_IMAGE = "/assets/community.svg";

const CommunityCard = ({ community }: CommunityCardProps) => {
  const [imageSrc, setImageSrc] = useState(community.image || FALLBACK_IMAGE);

  const ownerImage = community.ownerId.image || "/assets/profile.svg";

  return (
    <article className="flex flex-col gap-4 rounded-xl border border-dark-4 bg-dark-2 p-4 transition-colors hover:bg-dark-3">
      <div className="flex items-start gap-4">
        <Image
          src={imageSrc}
          alt={`${community.name} Community`}
          width={64}
          height={64}
          onError={() => {
            if (imageSrc !== FALLBACK_IMAGE) {
              setImageSrc(FALLBACK_IMAGE);
            }
          }}
          className="h-16 w-16 shrink-0 rounded-xl border border-dark-4 object-cover"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link
            href={`/communities/${community.publicId}`}
            className="truncate text-base font-semibold text-light-1 transition-colors hover:text-primary-500"
          >
            {community.name}
          </Link>

          <span className="text-xs text-gray-500">
            {community.visibility === "private"
              ? "Private Community"
              : "Public Community"}
          </span>

          <span className="text-xs text-gray-500">
            {community.memberCount}{" "}
            {community.memberCount === 1 ? "member" : "members"}
          </span>
        </div>
      </div>

      {community.description ? (
        <p className="line-clamp-3 whitespace-pre-wrap wrap-break-word text-sm text-gray-400">
          {community.description}
        </p>
      ) : (
        <p className="text-sm italic text-gray-500">
          No description available.
        </p>
      )}

      <div className="flex items-center gap-2 border-t border-dark-4 pt-3">
        <Image
          src={ownerImage}
          alt={`${community.ownerId.name}'s profile picture`}
          width={28}
          height={28}
          className="h-7 w-7 shrink-0 rounded-full object-cover"
        />

        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-gray-500">Created by</span>
          <Link
            href={`/@${community.ownerId.username}`}
            className="truncate text-xs font-medium text-light-1 hover:underline"
          >
            {community.ownerId.name}
          </Link>
        </div>

        <Link
          href={`/communities/${community.publicId}`}
          className="ml-auto shrink-0 text-xs font-semibold text-primary-500 hover:underline"
        >
          View Community
        </Link>
      </div>
    </article>
  );
};

export default CommunityCard;
