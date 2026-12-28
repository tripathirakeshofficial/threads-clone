"use client";

import { useEffect, useState, useTransition } from "react";

import type { NotificationPreferencesState } from "@/database/actions/settings.actions";
import { updateNotificationPreferencesAction } from "@/lib/actions/settings.actions";

interface NotificationsSettingsCardProps {
  initialPreferences: NotificationPreferencesState;
}

type CategoryKey = Exclude<keyof NotificationPreferencesState, "pauseAll">;

const NOTIFICATION_CATEGORIES: Array<{
  key: CategoryKey;
  label: string;
  description: string;
}> = [
  {
    key: "follows",
    label: "New followers",
    description: "Notify when someone follows your profile.",
  },
  {
    key: "followRequests",
    label: "Follow requests",
    description: "Notify when someone requests to follow your private account.",
  },
  {
    key: "likes",
    label: "Likes",
    description: "Notify when someone likes your threads or replies.",
  },
  {
    key: "replies",
    label: "Replies & quotes",
    description: "Notify when someone replies to or quotes your threads.",
  },
  {
    key: "mentions",
    label: "Mentions",
    description: "Notify when someone @mentions you.",
  },
  {
    key: "communities",
    label: "Communities",
    description: "Notify on join requests, approvals, and role updates.",
  },
  {
    key: "messages",
    label: "Direct messages",
    description: "Notify on new messages and message requests.",
  },
];

const NotificationsSettingsCard = ({
  initialPreferences,
}: NotificationsSettingsCardProps) => {
  const [preferences, setPreferences] =
    useState<NotificationPreferencesState>(initialPreferences);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setPreferences(initialPreferences);
  }, [initialPreferences]);

  const applyPreferenceChange = (
    patch: Partial<NotificationPreferencesState>,
  ) => {
    const previous = preferences;
    const next: NotificationPreferencesState = { ...previous, ...patch };

    setPreferences(next);
    setStatusMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      const result = await updateNotificationPreferencesAction(patch);

      if (!result.success) {
        setPreferences(previous);
        setErrorMessage(result.message);
        return;
      }

      setPreferences(result.data);
      setStatusMessage(result.message);
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-body-semibold text-light-1">
              Pause all notifications
            </h2>
            <p className="text-small-regular text-gray-500">
              Temporarily mute notification alerts while keeping your category
              preferences saved.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={preferences.pauseAll}
            aria-label="Pause all notifications"
            disabled={isPending}
            onClick={() =>
              applyPreferenceChange({ pauseAll: !preferences.pauseAll })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-60 ${
              preferences.pauseAll ? "bg-primary-500" : "bg-dark-4"
            }`}
          >
            <span
              className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow transition duration-200 ${
                preferences.pauseAll ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>

        {statusMessage && (
          <p className="text-small-medium text-emerald-400" role="status">
            {statusMessage}
          </p>
        )}

        {errorMessage && (
          <p className="text-small-medium text-red-400" role="alert">
            {errorMessage}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-body-semibold text-light-1">Activity alerts</h2>
          <p className="text-small-regular text-gray-500">
            Choose which activity categories generate notifications.
          </p>
        </div>

        <div className="divide-y divide-dark-4">
          {NOTIFICATION_CATEGORIES.map((item) => {
            const enabled = preferences[item.key];
            const disabled = isPending || preferences.pauseAll;

            return (
              <div
                key={item.key}
                className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <p className="text-small-semibold text-light-1">
                    {item.label}
                  </p>
                  <p className="text-small-regular text-gray-500">
                    {item.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  disabled={disabled}
                  onClick={() =>
                    applyPreferenceChange({ [item.key]: !enabled })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-60 ${
                    enabled ? "bg-primary-500" : "bg-dark-4"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow transition duration-200 ${
                      enabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default NotificationsSettingsCard;
