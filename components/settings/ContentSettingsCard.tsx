"use client";

import { X } from "lucide-react";
import { type FormEvent, useEffect, useState, useTransition } from "react";

import type { ContentPreferencesState } from "@/database/actions/settings.actions";
import { updateContentPreferencesAction } from "@/lib/actions/settings.actions";
import {
  type DefaultFeedOption,
  MAX_HIDDEN_WORD_LENGTH,
  MAX_HIDDEN_WORDS,
} from "@/lib/validations/settings";

interface ContentSettingsCardProps {
  initialPreferences: ContentPreferencesState;
}

const FEED_OPTIONS: Array<{
  value: DefaultFeedOption;
  label: string;
  description: string;
}> = [
  {
    value: "for_you",
    label: "For you",
    description: "Show recommended threads across the community.",
  },
  {
    value: "following",
    label: "Following",
    description: "Only show threads from accounts you follow.",
  },
];

const ContentSettingsCard = ({
  initialPreferences,
}: ContentSettingsCardProps) => {
  const [preferences, setPreferences] =
    useState<ContentPreferencesState>(initialPreferences);
  const [wordInput, setWordInput] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setPreferences(initialPreferences);
  }, [initialPreferences]);

  const applyPreferenceChange = (patch: Partial<ContentPreferencesState>) => {
    const previous = preferences;
    const next: ContentPreferencesState = { ...previous, ...patch };

    setPreferences(next);
    setStatusMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      const result = await updateContentPreferencesAction(patch);

      if (!result.success) {
        setPreferences(previous);
        setErrorMessage(result.message);
        return;
      }

      setPreferences(result.data);
      setStatusMessage(result.message);
    });
  };

  const handleAddWord = (event: FormEvent) => {
    event.preventDefault();
    const normalized = wordInput.trim().toLowerCase();

    if (!normalized) {
      setErrorMessage("Enter a word or phrase to hide.");
      setStatusMessage(null);
      return;
    }

    if (normalized.length > MAX_HIDDEN_WORD_LENGTH) {
      setErrorMessage(
        `Hidden word must be ${MAX_HIDDEN_WORD_LENGTH} characters or fewer.`,
      );
      setStatusMessage(null);
      return;
    }

    if (preferences.hiddenWords.includes(normalized)) {
      setErrorMessage(`"${normalized}" is already in your hidden words list.`);
      setStatusMessage(null);
      return;
    }

    if (preferences.hiddenWords.length >= MAX_HIDDEN_WORDS) {
      setErrorMessage(
        `You can hide up to ${MAX_HIDDEN_WORDS} words or phrases.`,
      );
      setStatusMessage(null);
      return;
    }

    const nextWords = [...preferences.hiddenWords, normalized];
    setWordInput("");
    applyPreferenceChange({ hiddenWords: nextWords });
  };

  const handleRemoveWord = (word: string) => {
    const nextWords = preferences.hiddenWords.filter((item) => item !== word);
    applyPreferenceChange({ hiddenWords: nextWords });
  };

  const handleClearAllWords = () => {
    if (preferences.hiddenWords.length === 0) return;
    applyPreferenceChange({ hiddenWords: [] });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-body-semibold text-light-1">Default home feed</h2>
          <p className="text-small-regular text-gray-500">
            Choose which feed opens first when you visit Home.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {FEED_OPTIONS.map((option) => {
            const isSelected = preferences.defaultFeed === option.value;

            return (
              <button
                key={option.value}
                type="button"
                disabled={isPending}
                aria-pressed={isSelected}
                onClick={() =>
                  applyPreferenceChange({ defaultFeed: option.value })
                }
                className={`flex flex-col items-start gap-1 rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? "border-primary-500 bg-primary-500/10"
                    : "border-dark-4 bg-dark-3/40 hover:bg-dark-3"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-small-semibold text-light-1">
                    {option.label}
                  </span>
                  <span
                    className={`size-3.5 rounded-full border ${
                      isSelected
                        ? "border-primary-500 bg-primary-500 ring-2 ring-primary-500/30"
                        : "border-gray-500"
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="text-subtle-medium text-gray-500">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="border-t border-dark-4 pt-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-small-semibold text-light-1">
              Hide sensitive media
            </h3>
            <p className="text-small-regular text-gray-500">
              Blur or hide potentially sensitive photos and attachments in your
              feed.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={preferences.hideSensitiveMedia}
            aria-label="Hide sensitive media"
            disabled={isPending}
            onClick={() =>
              applyPreferenceChange({
                hideSensitiveMedia: !preferences.hideSensitiveMedia,
              })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-60 ${
              preferences.hideSensitiveMedia ? "bg-primary-500" : "bg-dark-4"
            }`}
          >
            <span
              className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow transition duration-200 ${
                preferences.hideSensitiveMedia
                  ? "translate-x-5"
                  : "translate-x-0.5"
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

      <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <h2 className="text-body-semibold text-light-1">Hidden words</h2>
            <p className="text-small-regular text-gray-500">
              Filter threads and replies containing specific words or phrases (
              {preferences.hiddenWords.length}/{MAX_HIDDEN_WORDS}).
            </p>
          </div>

          {preferences.hiddenWords.length > 0 && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleClearAllWords}
              className="text-subtle-semibold text-red-400 transition-colors hover:text-red-300 disabled:opacity-50"
            >
              Clear all
            </button>
          )}
        </div>

        <form
          onSubmit={handleAddWord}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={wordInput}
            onChange={(e) => setWordInput(e.target.value)}
            placeholder="Add a word or phrase..."
            maxLength={MAX_HIDDEN_WORD_LENGTH}
            disabled={isPending}
            className="flex-1 rounded-xl border border-dark-4 bg-dark-1 px-3.5 py-2.5 text-small-regular text-light-1 placeholder:text-gray-500 focus:border-primary-500 focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isPending || wordInput.trim().length === 0}
            className="shrink-0 rounded-xl bg-primary-500 px-5 py-2.5 text-small-semibold text-white transition-colors hover:bg-primary-500/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add word
          </button>
        </form>

        {preferences.hiddenWords.length === 0 ? (
          <p className="text-small-regular text-gray-500">
            No hidden words yet.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {preferences.hiddenWords.map((word) => (
              <li
                key={word}
                className="inline-flex items-center gap-1.5 rounded-full border border-dark-4 bg-dark-3 px-3 py-1.5 text-small-medium text-light-1"
              >
                <span>{word}</span>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleRemoveWord(word)}
                  aria-label={`Remove ${word}`}
                  className="rounded-full p-0.5 text-gray-500 transition-colors hover:bg-dark-4 hover:text-light-1 disabled:opacity-50"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default ContentSettingsCard;
