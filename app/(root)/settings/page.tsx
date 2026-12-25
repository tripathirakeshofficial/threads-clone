import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import AppearanceSettingsCard from "@/components/settings/AppearanceSettingsCard";
import InteractionControlsCard from "@/components/settings/InteractionControlsCard";
import PrivacySettingsCard from "@/components/settings/PrivacySettingsCard";
import SettingsSectionTabs from "@/components/settings/SettingsSectionTabs";
import { getFollowState } from "@/database/actions/follow.actions";
import { getUserInteractionControls } from "@/database/actions/settings.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import {
  parseSettingsSection,
  type SettingsSection,
} from "@/lib/validations/settings";

interface SettingsPageProps {
  searchParams?: Promise<{ section?: string }>;
}

const UPCOMING_SECTION_COPY: Record<
  Exclude<SettingsSection, "privacy" | "appearance">,
  { title: string; description: string }
> = {
  notifications: {
    title: "Notification preferences",
    description:
      "Pause notifications or customize activity alerts for follows, likes, replies, mentions, and communities. Coming in Phase 2.",
  },
  content: {
    title: "Content preferences",
    description:
      "Choose your default home feed and manage hidden words to filter replies and threads. Coming in Phase 3.",
  },
  account: {
    title: "Account & security",
    description:
      "Manage security sessions, deactivate your profile, or permanently delete your account. Coming in Phase 5.",
  },
};

export default async function SettingsPage({
  searchParams,
}: SettingsPageProps) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  const user = await getUserByClerkId(userId);

  if (!user) {
    redirect("/onboarding");
  }

  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const activeSection = parseSettingsSection(resolvedSearchParams?.section);

  const currentUserId = String(user._id);
  const [followState, interactionControls] = await Promise.all([
    getFollowState(currentUserId, currentUserId),
    getUserInteractionControls(currentUserId),
  ]);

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
            Manage your account privacy, interactions, and preferences.
          </p>
        </div>
      </div>

      <SettingsSectionTabs activeSection={activeSection} />

      {activeSection === "privacy" && (
        <div className="space-y-6">
          <PrivacySettingsCard
            initialIsPrivate={Boolean(user.isPrivate)}
            pendingRequestsCount={followState.pendingRequestsCount}
          />
          <InteractionControlsCard
            initialAllowMentions={
              interactionControls?.allowMentions ?? "everyone"
            }
            initialDefaultReplyAudience={
              interactionControls?.defaultReplyAudience ?? "everyone"
            }
            initialHideLikeCounts={interactionControls?.hideLikeCounts ?? false}
          />
        </div>
      )}

      {activeSection === "appearance" && <AppearanceSettingsCard />}

      {(activeSection === "notifications" ||
        activeSection === "content" ||
        activeSection === "account") && (
        <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6 space-y-2">
          <h2 className="text-body-semibold text-light-1">
            {UPCOMING_SECTION_COPY[activeSection].title}
          </h2>
          <p className="text-small-regular text-gray-500">
            {UPCOMING_SECTION_COPY[activeSection].description}
          </p>
        </section>
      )}
    </section>
  );
}
