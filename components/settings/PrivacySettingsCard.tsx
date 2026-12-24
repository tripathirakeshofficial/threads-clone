"use client";

import { useState, useTransition } from "react";

import { updateAccountPrivacyAction } from "@/lib/actions/follow.actions";

interface PrivacySettingsCardProps {
  initialIsPrivate: boolean;
  pendingRequestsCount: number;
}

export default function PrivacySettingsCard({
  initialIsPrivate,
  pendingRequestsCount,
}: PrivacySettingsCardProps) {
  const [isPrivate, setIsPrivate] = useState(initialIsPrivate);
  const [pendingCount, setPendingCount] = useState(pendingRequestsCount);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleToggle = () => {
    const nextValue = !isPrivate;
    setFeedback(null);

    startTransition(async () => {
      const result = await updateAccountPrivacyAction(nextValue);

      if (!result.success) {
        setFeedback({
          type: "error",
          text: result.message ?? "Unable to update privacy settings.",
        });
        return;
      }

      setIsPrivate(Boolean(result.isPrivate));
      if (!result.isPrivate) {
        setPendingCount(0);
      }

      setFeedback({
        type: "success",
        text: result.message ?? "Privacy settings updated.",
      });
    });
  };

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-950/60 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-white">Private account</h2>
          <p className="text-sm text-neutral-400">
            When your account is private, only followers you approve can see
            your threads and follower list.
          </p>
          {isPrivate && pendingCount > 0 && (
            <p className="pt-1 text-xs text-neutral-500">
              Switching to public will automatically approve your {pendingCount}{" "}
              pending follow {pendingCount === 1 ? "request" : "requests"}.
            </p>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isPrivate}
          aria-label="Toggle private account"
          disabled={isPending}
          onClick={handleToggle}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-black disabled:cursor-not-allowed disabled:opacity-60 ${
            isPrivate ? "bg-indigo-500" : "bg-neutral-700"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
              isPrivate ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      {feedback && (
        <p
          className={`mt-4 text-sm ${
            feedback.type === "error" ? "text-red-400" : "text-emerald-400"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}
