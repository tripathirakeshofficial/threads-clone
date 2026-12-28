import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import AccountSettingsCard from "@/components/settings/AccountSettingsCard";
import AppearanceSettingsCard from "@/components/settings/AppearanceSettingsCard";
import ContentSettingsCard from "@/components/settings/ContentSettingsCard";
import InteractionControlsCard from "@/components/settings/InteractionControlsCard";
import NotificationsSettingsCard from "@/components/settings/NotificationsSettingsCard";
import PrivacySettingsCard from "@/components/settings/PrivacySettingsCard";
import SettingsSectionTabs from "@/components/settings/SettingsSectionTabs";
import { getFollowState } from "@/database/actions/follow.actions";
import {
  DEFAULT_CONTENT_PREFERENCES,
  DEFAULT_NOTIFICATION_PREFERENCES,
  getUserContentPreferences,
  getUserInteractionControls,
  getUserNotificationPreferences,
} from "@/database/actions/settings.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import { parseSettingsSection } from "@/lib/validations/settings";

interface SettingsPageProps {
  searchParams?: Promise<{ section?: string }>;
}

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
  const [
    followState,
    interactionControls,
    notificationPreferences,
    contentPreferences,
  ] = await Promise.all([
    getFollowState(currentUserId, currentUserId),
    getUserInteractionControls(currentUserId),
    activeSection === "notifications"
      ? getUserNotificationPreferences(currentUserId)
      : Promise.resolve(null),
    activeSection === "content"
      ? getUserContentPreferences(currentUserId)
      : Promise.resolve(null),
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
            initialHideCounts={interactionControls?.hideCounts ?? false}
          />
        </div>
      )}

      {activeSection === "notifications" && (
        <NotificationsSettingsCard
          initialPreferences={
            notificationPreferences ?? DEFAULT_NOTIFICATION_PREFERENCES
          }
        />
      )}

      {activeSection === "content" && (
        <ContentSettingsCard
          initialPreferences={contentPreferences ?? DEFAULT_CONTENT_PREFERENCES}
        />
      )}

      {activeSection === "account" && (
        <AccountSettingsCard
          username={user.username}
          name={user.name}
          clerkId={user.clerkId}
        />
      )}

      {activeSection === "appearance" && <AppearanceSettingsCard />}
    </section>
  );
}
