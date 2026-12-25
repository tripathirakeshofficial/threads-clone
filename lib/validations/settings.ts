import { z } from "zod";

import {
  ALLOW_MENTIONS_OPTIONS,
  REPLY_AUDIENCE_OPTIONS,
} from "@/database/models/user.model";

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
  hideLikeCounts: z.boolean(),
});

export const UpdateInteractionControlsSchema =
  InteractionControlsSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one interaction setting must be provided.",
    },
  );

export type InteractionControlsInput = z.infer<
  typeof InteractionControlsSchema
>;
export type UpdateInteractionControlsInput = z.infer<
  typeof UpdateInteractionControlsSchema
>;
