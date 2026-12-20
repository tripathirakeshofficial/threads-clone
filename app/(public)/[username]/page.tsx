import { auth } from "@clerk/nextjs/server";
import Image from "next/image";
import { notFound } from "next/navigation";

import ThreadComposer from "@/components/forms/ThreadComposer";
import ThreadCard from "@/components/threads/ThreadCard";
import {
  getUserThreadCount,
  getUserThreads,
} from "@/database/actions/thread.actions";
import {
  getUserByClerkId,
  getUserByUsername,
} from "@/database/actions/user.actions";
import { buildThreadCardData } from "@/lib/utils/thread.utils";

interface ProfilePageProps {
  params: Promise<{
    username: string;
  }>;
}

export default async function ProfilePage({ params }: ProfilePageProps) {
  const { username: usernameParam } = await params;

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

  // Compare database user IDs to determine profile ownership.
  const isOwner = Boolean(viewer && String(viewer._id) === String(profile._id));

  // Fetch only top-level threads and their total count.
  const [threads, threadCount] = await Promise.all([
    getUserThreads(profile._id),
    getUserThreadCount(profile._id),
  ]);

  // Guests can see like counts but cannot have liked-thread records.
  const profileThreads = await buildThreadCardData(
    threads,
    viewer?._id ?? null,
  );

  const avatar = profile.image || "/assets/profile.svg";

  return (
    <section>
      <div className="flex flex-col gap-6 border-b border-dark-4 pb-6">
        <div className="flex items-center gap-4">
          <Image
            src={avatar}
            alt={`${profile.name}'s profile picture`}
            width={88}
            height={88}
            className="size-22 rounded-full object-cover"
            priority
          />

          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-heading2-bold text-light-1">{profile.name}</h1>

            <p className="text-small-regular text-gray-500">
              @{profile.username}
            </p>
          </div>
        </div>

        {profile.bio && (
          <p className="whitespace-pre-wrap text-base-regular text-light-2">
            {profile.bio}
          </p>
        )}

        <p className="text-small-regular text-gray-500">
          <span className="font-semibold text-light-1">{threadCount}</span>{" "}
          {threadCount === 1 ? "thread" : "threads"}
        </p>
      </div>

      {isOwner && (
        <div className="border-b border-dark-4 py-6">
          <ThreadComposer />
        </div>
      )}

      <div className="mt-1 flex flex-col">
        {profileThreads.length === 0 ? (
          <p className="no-result">
            {isOwner
              ? "You haven't posted any threads yet."
              : "No threads posted yet."}
          </p>
        ) : (
          profileThreads.map((thread) => (
            <ThreadCard key={thread.id} {...thread} />
          ))
        )}
      </div>
    </section>
  );
}
