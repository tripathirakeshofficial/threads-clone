import { describe, expect, it } from "vitest";

import {
  extractHashtags,
  extractMentions,
  MAX_THREAD_HASHTAGS,
  MAX_THREAD_MENTIONS,
  tokenizeThreadText,
} from "@/lib/utils/thread-text.utils";

describe("lib/utils/thread-text.utils", () => {
  describe("extractMentions", () => {
    it("returns an empty array for empty text or text without valid mentions", () => {
      expect(extractMentions("")).toEqual([]);
      expect(extractMentions("Plain text without mentions")).toEqual([]);
      expect(extractMentions("test@example.com @@alice @ab")).toEqual([]);
      expect(extractMentions(`@${"a".repeat(31)}`)).toEqual([]);
      expect(extractMentions("https://example.com/@alice")).toEqual([]);
    });

    it("extracts normalized, deduplicated mentions and strips trailing punctuation", () => {
      expect(
        extractMentions("Hey @Alice, meet @bob_123 and @ALICE! (@charlie)"),
      ).toEqual(["alice", "bob_123", "charlie"]);
    });

    it("caps extracted mentions at MAX_THREAD_MENTIONS", () => {
      const text = Array.from(
        { length: MAX_THREAD_MENTIONS + 5 },
        (_, i) => `@user_${i}`,
      ).join(" ");

      const result = extractMentions(text);
      expect(result).toHaveLength(MAX_THREAD_MENTIONS);
      expect(result[0]).toBe("user_0");
      expect(result.at(-1)).toBe(`user_${MAX_THREAD_MENTIONS - 1}`);
    });
  });

  describe("extractHashtags", () => {
    it("returns an empty array for empty text or text without valid hashtags", () => {
      expect(extractHashtags("")).toEqual([]);
      expect(extractHashtags("No tags here")).toEqual([]);
      expect(extractHashtags("word#tag ##double #")).toEqual([]);
      expect(extractHashtags(`#${"a".repeat(51)}`)).toEqual([]);
      expect(extractHashtags("https://example.com/docs#section")).toEqual([]);
    });

    it("extracts normalized, deduplicated hashtags including 1-character tags", () => {
      expect(
        extractHashtags("#NextJS is great with #a, #nextjs. (#React_19)"),
      ).toEqual(["nextjs", "a", "react_19"]);
    });

    it("caps extracted hashtags at MAX_THREAD_HASHTAGS", () => {
      const text = Array.from(
        { length: MAX_THREAD_HASHTAGS + 4 },
        (_, i) => `#tag_${i}`,
      ).join(" ");

      const result = extractHashtags(text);
      expect(result).toHaveLength(MAX_THREAD_HASHTAGS);
      expect(result[0]).toBe("tag_0");
      expect(result.at(-1)).toBe(`tag_${MAX_THREAD_HASHTAGS - 1}`);
    });
  });

  describe("tokenizeThreadText", () => {
    it("returns an empty array for empty text", () => {
      expect(tokenizeThreadText("")).toEqual([]);
    });

    it("tokenizes mentions, hashtags, URLs, and surrounding plain text", () => {
      expect(
        tokenizeThreadText(
          "Hi @Alice! Visit https://example.com/@bob#top for #NextJS.",
        ),
      ).toEqual([
        { type: "text", value: "Hi " },
        { type: "mention", value: "@Alice", username: "alice" },
        {
          type: "text",
          value: "! Visit https://example.com/@bob#top for ",
        },
        { type: "hashtag", value: "#NextJS", tag: "nextjs" },
        { type: "text", value: "." },
      ]);
    });

    it("keeps unverified mentions as plain text when allowedMentions is provided", () => {
      expect(
        tokenizeThreadText("@ghost_1 @Alice and @ghost_2 #React", [
          "  ALICE  ",
        ]),
      ).toEqual([
        { type: "text", value: "@ghost_1 " },
        { type: "mention", value: "@Alice", username: "alice" },
        { type: "text", value: " and @ghost_2 " },
        { type: "hashtag", value: "#React", tag: "react" },
      ]);
    });

    it("keeps leading URLs as plain text", () => {
      expect(tokenizeThreadText("https://example.com#frag hello")).toEqual([
        { type: "text", value: "https://example.com#frag hello" },
      ]);
    });
  });
});
