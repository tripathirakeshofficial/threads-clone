"use client";

import { useState, useTransition } from "react";

import type {
  AllowMentionsOption,
  ReplyAudienceOption,
} from "@/database/models/user.model";
import { updateInteractionControlsAction } from "@/lib/actions/settings.actions";

interface InteractionControlsCardProps {
  initialAllowMentions: AllowMentionsOption;
  initialDefaultReplyAudience: ReplyAudienceOption;
  initialHideCounts: boolean;
}

const MENTION_OPTIONS: Array<{
  value: AllowMentionsOption;
  label: string;
  description: string;
}> = [
  {
    value: "everyone",
    label: "Everyone",
    description: "Anyone on Threads can @mention you.",
  },
  {
    value: "following",
    label: "Profiles you follow",
    description: "Only accounts you follow can @mention you.",
  },
  {
    value: "none",
    label: "No one",
    description: "No one can @mention you in threads or replies.",
  },
];

const REPLY_AUDIENCE_OPTIONS: Array<{
  value: ReplyAudienceOption;
  label: string;
  description: string;
}> = [
  {
    value: "everyone",
    label: "Everyone",
    description: "Anyone who can view your thread can reply.",
  },
  {
    value: "following",
    label: "Profiles you follow",
    description: "Only people you follow can reply to your threads.",
  },
  {
    value: "mentioned",
    label: "Mentioned only",
    description: "Only accounts you @mention in the thread can reply.",
  },
];

export default function InteractionControlsCard({
  initialAllowMentions,
  initialDefaultReplyAudience,
  initialHideCounts,
}: InteractionControlsCardProps) {
  const [allowMentions, setAllowMentions] =
    useState<AllowMentionsOption>(initialAllowMentions);
  const [defaultReplyAudience, setDefaultReplyAudience] =
    useState<ReplyAudienceOption>(initialDefaultReplyAudience);
  const [hideCounts, setHideCounts] = useState<boolean>(initialHideCounts);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleMentionsChange = (nextValue: AllowMentionsOption) => {
    if (nextValue === allowMentions) return;
    const previousValue = allowMentions;
    setAllowMentions(nextValue);
    setFeedback(null);

    startTransition(async () => {
      const result = await updateInteractionControlsAction({
        allowMentions: nextValue,
      });

      if (!result.success) {
        setAllowMentions(previousValue);
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setAllowMentions(result.data.allowMentions);
      setFeedback({ type: "success", text: result.message });
    });
  };

  const handleReplyAudienceChange = (nextValue: ReplyAudienceOption) => {
    if (nextValue === defaultReplyAudience) return;
    const previousValue = defaultReplyAudience;
    setDefaultReplyAudience(nextValue);
    setFeedback(null);

    startTransition(async () => {
      const result = await updateInteractionControlsAction({
        defaultReplyAudience: nextValue,
      });

      if (!result.success) {
        setDefaultReplyAudience(previousValue);
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setDefaultReplyAudience(result.data.defaultReplyAudience);
      setFeedback({ type: "success", text: result.message });
    });
  };

  const handleHideCountsToggle = () => {
    const previousValue = hideCounts;
    const nextValue = !hideCounts;
    setHideCounts(nextValue);
    setFeedback(null);

    startTransition(async () => {
      const result = await updateInteractionControlsAction({
        hideCounts: nextValue,
      });

      if (!result.success) {
        setHideCounts(previousValue);
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setHideCounts(result.data.hideCounts);
      setFeedback({ type: "success", text: result.message });
    });
  };

  return (
    <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6 space-y-6">
      <div className="space-y-1">
        <h2 className="text-body-semibold text-light-1">Interactions</h2>
        <p className="text-small-regular text-gray-500">
          Control how people can mention you, reply to your threads, and view
          interaction counts.
        </p>
      </div>

      {/* Mentions control */}
      <fieldset
        disabled={isPending}
        className="space-y-3 border-t border-dark-4 pt-5"
      >
        <legend className="text-small-semibold text-light-1">
          Who can @mention you
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {MENTION_OPTIONS.map((option) => {
            const isSelected = allowMentions === option.value;
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors ${
                  isSelected
                    ? "border-primary-500 bg-primary-500/10"
                    : "border-dark-4 bg-dark-3/40 hover:border-gray-500"
                } ${isPending ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-small-semibold text-light-1">
                    {option.label}
                  </span>
                  <input
                    type="radio"
                    name="allowMentions"
                    value={option.value}
                    checked={isSelected}
                    onChange={() => handleMentionsChange(option.value)}
                    className="h-4 w-4 accent-primary-500"
                  />
                </span>
                <span className="text-subtle-medium text-gray-500">
                  {option.description}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Default reply audience */}
      <fieldset
        disabled={isPending}
        className="space-y-3 border-t border-dark-4 pt-5"
      >
        <legend className="text-small-semibold text-light-1">
          Default reply audience
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {REPLY_AUDIENCE_OPTIONS.map((option) => {
            const isSelected = defaultReplyAudience === option.value;
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors ${
                  isSelected
                    ? "border-primary-500 bg-primary-500/10"
                    : "border-dark-4 bg-dark-3/40 hover:border-gray-500"
                } ${isPending ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-small-semibold text-light-1">
                    {option.label}
                  </span>
                  <input
                    type="radio"
                    name="defaultReplyAudience"
                    value={option.value}
                    checked={isSelected}
                    onChange={() => handleReplyAudienceChange(option.value)}
                    className="h-4 w-4 accent-primary-500"
                  />
                </span>
                <span className="text-subtle-medium text-gray-500">
                  {option.description}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Hide interaction counts */}
      <div className="flex items-start justify-between gap-4 border-t border-dark-4 pt-5">
        <div className="space-y-1">
          <h3 className="text-small-semibold text-light-1">
            Hide interaction counts
          </h3>
          <p className="text-small-regular text-gray-500">
            Hide numeric like, reply, repost, and quote counts on your threads
            and across your feed. You can still interact with threads as usual.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={hideCounts}
          aria-label="Toggle hide interaction counts"
          disabled={isPending}
          onClick={handleHideCountsToggle}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 focus:ring-offset-dark-1 disabled:cursor-not-allowed disabled:opacity-60 ${
            hideCounts ? "bg-primary-500" : "bg-dark-4"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-light-1 transition-transform ${
              hideCounts ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      {feedback && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={`text-small-regular ${
            feedback.type === "error" ? "text-red-400" : "text-emerald-400"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}
