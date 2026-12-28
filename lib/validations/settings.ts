import { z } from "zod";

export const ALLOW_MENTIONS_OPTIONS = [
  "everyone",
  "following",
  "none",
] as const;
export type AllowMentionsOption = (typeof ALLOW_MENTIONS_OPTIONS)[number];

export const REPLY_AUDIENCE_OPTIONS = [
  "everyone",
  "following",
  "mentioned",
] as const;
export type ReplyAudienceOption = (typeof REPLY_AUDIENCE_OPTIONS)[number];

export const DEFAULT_FEED_OPTIONS = ["for_you", "following"] as const;
export type DefaultFeedOption = (typeof DEFAULT_FEED_OPTIONS)[number];

export const SETTINGS_SECTIONS = [
  "privacy",
  "notifications",
  "content",
  "account",
  "appearance",
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export function parseSettingsSection(value?: string | null): SettingsSection {
  if (!value) return "privacy";
  const normalized = value.toLowerCase();
  return (SETTINGS_SECTIONS as readonly string[]).includes(normalized)
    ? (normalized as SettingsSection)
    : "privacy";
}

export const InteractionControlsSchema = z.object({
  allowMentions: z.enum(ALLOW_MENTIONS_OPTIONS),
  defaultReplyAudience: z.enum(REPLY_AUDIENCE_OPTIONS),
  hideCounts: z.boolean(),
});

export const UpdateInteractionControlsSchema =
  InteractionControlsSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one interaction setting must be provided.",
    },
  );

export const NotificationPreferencesSchema = z.object({
  pauseAll: z.boolean(),
  follows: z.boolean(),
  followRequests: z.boolean(),
  likes: z.boolean(),
  replies: z.boolean(),
  mentions: z.boolean(),
  communities: z.boolean(),
  messages: z.boolean(),
});

export const UpdateNotificationPreferencesSchema =
  NotificationPreferencesSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one notification setting must be provided.",
    },
  );

export const MAX_HIDDEN_WORDS = 50;
export const MAX_HIDDEN_WORD_LENGTH = 50;

export const HiddenWordSchema = z
  .string()
  .trim()
  .min(1, "Hidden word cannot be empty.")
  .max(
    MAX_HIDDEN_WORD_LENGTH,
    `Hidden word must be ${MAX_HIDDEN_WORD_LENGTH} characters or fewer.`,
  )
  .transform((word) => word.toLowerCase());

export const ContentPreferencesSchema = z.object({
  defaultFeed: z.enum(DEFAULT_FEED_OPTIONS),
  hideSensitiveMedia: z.boolean(),
  hiddenWords: z
    .array(HiddenWordSchema)
    .max(
      MAX_HIDDEN_WORDS,
      `You can hide up to ${MAX_HIDDEN_WORDS} words or phrases.`,
    )
    .transform((words) => Array.from(new Set(words))),
});

export const UpdateContentPreferencesSchema =
  ContentPreferencesSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one content setting must be provided.",
    },
  );

export type InteractionControlsInput = z.infer<
  typeof InteractionControlsSchema
>;
export type UpdateInteractionControlsInput = z.infer<
  typeof UpdateInteractionControlsSchema
>;
export type NotificationPreferencesInput = z.infer<
  typeof NotificationPreferencesSchema
>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof UpdateNotificationPreferencesSchema
>;
export type ContentPreferencesInput = z.infer<typeof ContentPreferencesSchema>;
export type UpdateContentPreferencesInput = z.infer<
  typeof UpdateContentPreferencesSchema
>;
