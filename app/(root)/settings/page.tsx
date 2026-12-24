import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import AppearanceSettingsCard from "@/components/settings/AppearanceSettingsCard";
import PrivacySettingsCard from "@/components/settings/PrivacySettingsCard";
import { getFollowState } from "@/database/actions/follow.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";

export default async function SettingsPage() {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(userId);

  if (!user) {
    redirect("/onboarding");
  }

  const currentUserId = String(user._id);
  const followState = await getFollowState(currentUserId, currentUserId);

  return (
    <section className="mx-auto w-full max-w-2xl space-y-6">
      <div className="space-y-3">
        <Link
          href={`/@${user.username}`}
          className="inline-flex items-center gap-2 text-small-medium text-gray-500 transition-colors hover:text-light-1"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
          <span>Back to profile</span>
        </Link>

        <div className="space-y-1">
          <h1 className="text-heading2-bold text-light-1">Settings</h1>
          <p className="text-small-regular text-gray-500">
            Manage your account privacy and preferences.
          </p>
        </div>
      </div>

      <PrivacySettingsCard
        initialIsPrivate={Boolean(user.isPrivate)}
        pendingRequestsCount={followState.pendingRequestsCount}
      />

      <AppearanceSettingsCard />
    </section>
  );
}
