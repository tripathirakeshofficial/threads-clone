import { describe, expect, it } from "vitest";

import {
  ContentPreferencesSchema,
  HiddenWordSchema,
  InteractionControlsSchema,
  MAX_HIDDEN_WORD_LENGTH,
  MAX_HIDDEN_WORDS,
  NotificationPreferencesSchema,
  parseSettingsSection,
  SETTINGS_SECTIONS,
  UpdateContentPreferencesSchema,
  UpdateInteractionControlsSchema,
  UpdateNotificationPreferencesSchema,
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
        hideCounts: true,
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data).toEqual({
          allowMentions: "following",
          defaultReplyAudience: "mentioned",
          hideCounts: true,
        });
      }
    });

    it("rejects invalid enum values or missing boolean fields", () => {
      expect(
        InteractionControlsSchema.safeParse({
          allowMentions: "nobody",
          defaultReplyAudience: "everyone",
          hideCounts: false,
        }).success,
      ).toBe(false);

      expect(
        InteractionControlsSchema.safeParse({
          allowMentions: "everyone",
          defaultReplyAudience: "followers_only",
          hideCounts: false,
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
        UpdateInteractionControlsSchema.safeParse({ hideCounts: true }).success,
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

  describe("NotificationPreferencesSchema", () => {
    it("accepts valid full notification preferences", () => {
      const parsed = NotificationPreferencesSchema.safeParse({
        pauseAll: false,
        follows: true,
        followRequests: true,
        likes: false,
        replies: true,
        mentions: true,
        communities: false,
        messages: true,
      });

      expect(parsed.success).toBe(true);
    });

    it("rejects missing or non-boolean fields", () => {
      expect(
        NotificationPreferencesSchema.safeParse({
          pauseAll: "yes",
          follows: true,
        }).success,
      ).toBe(false);
    });
  });

  describe("UpdateNotificationPreferencesSchema", () => {
    it("accepts partial updates with at least one field", () => {
      expect(
        UpdateNotificationPreferencesSchema.safeParse({ pauseAll: true })
          .success,
      ).toBe(true);
      expect(
        UpdateNotificationPreferencesSchema.safeParse({
          likes: false,
          replies: true,
        }).success,
      ).toBe(true);
    });

    it("rejects an empty object", () => {
      const result = UpdateNotificationPreferencesSchema.safeParse({});

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          "At least one notification setting must be provided.",
        );
      }
    });
  });

  describe("HiddenWordSchema", () => {
    it("trims and lowercases valid words", () => {
      const parsed = HiddenWordSchema.safeParse("  Spoilers!  ");

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data).toBe("spoilers!");
      }
    });

    it("rejects empty/whitespace-only strings and overly long words", () => {
      expect(HiddenWordSchema.safeParse("   ").success).toBe(false);
      expect(
        HiddenWordSchema.safeParse("a".repeat(MAX_HIDDEN_WORD_LENGTH + 1))
          .success,
      ).toBe(false);
    });
  });

  describe("ContentPreferencesSchema", () => {
    it("normalizes and deduplicates hidden words", () => {
      const parsed = ContentPreferencesSchema.safeParse({
        defaultFeed: "following",
        hideSensitiveMedia: true,
        hiddenWords: ["  Spoiler ", "spoiler", "CRYPTO"],
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data).toEqual({
          defaultFeed: "following",
          hideSensitiveMedia: true,
          hiddenWords: ["spoiler", "crypto"],
        });
      }
    });

    it("rejects invalid defaultFeed values and too many hidden words", () => {
      expect(
        ContentPreferencesSchema.safeParse({
          defaultFeed: "trending",
          hideSensitiveMedia: false,
          hiddenWords: [],
        }).success,
      ).toBe(false);

      const tooManyWords = Array.from(
        { length: MAX_HIDDEN_WORDS + 1 },
        (_, i) => `word${i}`,
      );
      expect(
        ContentPreferencesSchema.safeParse({
          defaultFeed: "for_you",
          hideSensitiveMedia: false,
          hiddenWords: tooManyWords,
        }).success,
      ).toBe(false);
    });
  });

  describe("UpdateContentPreferencesSchema", () => {
    it("accepts partial updates with at least one field", () => {
      expect(
        UpdateContentPreferencesSchema.safeParse({ defaultFeed: "following" })
          .success,
      ).toBe(true);
      expect(
        UpdateContentPreferencesSchema.safeParse({ hideSensitiveMedia: true })
          .success,
      ).toBe(true);
      expect(
        UpdateContentPreferencesSchema.safeParse({ hiddenWords: ["mute"] })
          .success,
      ).toBe(true);
    });

    it("rejects an empty object", () => {
      const result = UpdateContentPreferencesSchema.safeParse({});

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          "At least one content setting must be provided.",
        );
      }
    });
  });
});
