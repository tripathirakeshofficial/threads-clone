import { describe, expect, it, vi } from "vitest";

vi.mock("@/database/models/user.model", () => ({
  ALLOW_MENTIONS_OPTIONS: ["everyone", "following", "none"],
  REPLY_AUDIENCE_OPTIONS: ["everyone", "following", "mentioned"],
}));

import {
  InteractionControlsSchema,
  parseSettingsSection,
  SETTINGS_SECTIONS,
  UpdateInteractionControlsSchema,
} from "@/lib/validations/settings";

describe("lib/validations/settings", () => {
  describe("SETTINGS_SECTIONS", () => {
    it("exposes the expected settings sections in order", () => {
      expect(SETTINGS_SECTIONS).toEqual([
        "privacy",
        "notifications",
        "content",
        "account",
        "appearance",
      ]);
    });
  });

  describe("parseSettingsSection", () => {
    it("defaults to privacy when missing, null, empty, or unknown", () => {
      expect(parseSettingsSection()).toBe("privacy");
      expect(parseSettingsSection(null)).toBe("privacy");
      expect(parseSettingsSection("")).toBe("privacy");
      expect(parseSettingsSection("interactions")).toBe("privacy");
      expect(parseSettingsSection("unknown")).toBe("privacy");
    });

    it("normalizes case and returns valid sections", () => {
      expect(parseSettingsSection("PRIVACY")).toBe("privacy");
      expect(parseSettingsSection("Notifications")).toBe("notifications");
      expect(parseSettingsSection("CONTENT")).toBe("content");
      expect(parseSettingsSection("Account")).toBe("account");
      expect(parseSettingsSection("Appearance")).toBe("appearance");
    });
  });

  describe("InteractionControlsSchema", () => {
    it("accepts valid full interaction controls", () => {
      const parsed = InteractionControlsSchema.safeParse({
        allowMentions: "following",
        defaultReplyAudience: "mentioned",
        hideLikeCounts: true,
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data).toEqual({
          allowMentions: "following",
          defaultReplyAudience: "mentioned",
          hideLikeCounts: true,
        });
      }
    });

    it("rejects invalid enum values or missing boolean fields", () => {
      expect(
        InteractionControlsSchema.safeParse({
          allowMentions: "nobody",
          defaultReplyAudience: "everyone",
          hideLikeCounts: false,
        }).success,
      ).toBe(false);

      expect(
        InteractionControlsSchema.safeParse({
          allowMentions: "everyone",
          defaultReplyAudience: "followers_only",
          hideLikeCounts: false,
        }).success,
      ).toBe(false);

      expect(
        InteractionControlsSchema.safeParse({
          allowMentions: "everyone",
          defaultReplyAudience: "everyone",
        }).success,
      ).toBe(false);
    });
  });

  describe("UpdateInteractionControlsSchema", () => {
    it("accepts partial updates with at least one field", () => {
      expect(
        UpdateInteractionControlsSchema.safeParse({ hideLikeCounts: true })
          .success,
      ).toBe(true);
      expect(
        UpdateInteractionControlsSchema.safeParse({ allowMentions: "none" })
          .success,
      ).toBe(true);
      expect(
        UpdateInteractionControlsSchema.safeParse({
          defaultReplyAudience: "following",
        }).success,
      ).toBe(true);
    });

    it("rejects an empty object", () => {
      const result = UpdateInteractionControlsSchema.safeParse({});

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          "At least one interaction setting must be provided.",
        );
      }
    });
  });
});
