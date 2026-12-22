import { describe, expect, it } from "vitest";

import {
  buildTopResultsPage,
  MAX_PAGE,
  MAX_SEARCH_LENGTH,
  PAGE_LIMIT,
  parseHashtagSearchTerm,
  parseSearchParams,
  toPublicThreads,
  toPublicUsers,
} from "@/lib/search/search-helpers";

describe("lib/search/search-helpers", () => {
  describe("parseHashtagSearchTerm", () => {
    it("extracts and lowercases valid #hashtag queries", () => {
      expect(parseHashtagSearchTerm("  #NextJS  ")).toBe("nextjs");
      expect(parseHashtagSearchTerm("#a")).toBe("a");
      expect(parseHashtagSearchTerm(`#${"a".repeat(50)}`)).toBe("a".repeat(50));
    });

    it("returns null for non-hashtag or invalid hashtag queries", () => {
      expect(parseHashtagSearchTerm("")).toBeNull();
      expect(parseHashtagSearchTerm("#")).toBeNull();
      expect(parseHashtagSearchTerm("nextjs")).toBeNull();
      expect(parseHashtagSearchTerm("#two words")).toBeNull();
      expect(parseHashtagSearchTerm("#bad-tag")).toBeNull();
      expect(parseHashtagSearchTerm(`#${"a".repeat(51)}`)).toBeNull();
    });
  });

  describe("parseSearchParams", () => {
    it("parses valid params with default tab and page", () => {
      const params = new URLSearchParams("q=%20%20react%20%20");

      expect(parseSearchParams(params)).toEqual({
        ok: true,
        searchTerm: "react",
        tab: "top",
        requestedPage: 1,
      });
    });

    it("accepts short and 50-character #hashtag queries", () => {
      expect(parseSearchParams(new URLSearchParams({ q: "#a" }))).toEqual({
        ok: true,
        searchTerm: "#a",
        tab: "top",
        requestedPage: 1,
      });

      const maxTag = `#${"x".repeat(50)}`;
      expect(parseSearchParams(new URLSearchParams({ q: maxTag }))).toEqual({
        ok: true,
        searchTerm: maxTag,
        tab: "top",
        requestedPage: 1,
      });
    });

    it("accepts all valid tabs and boundary page numbers", () => {
      for (const tab of ["top", "people", "usernames", "threads"] as const) {
        const params = new URLSearchParams({
          q: "nextjs",
          tab,
          page: String(MAX_PAGE),
        });

        expect(parseSearchParams(params)).toEqual({
          ok: true,
          searchTerm: "nextjs",
          tab,
          requestedPage: MAX_PAGE,
        });
      }
    });

    it("rejects missing, too-short, or too-long search queries", () => {
      expect(parseSearchParams(new URLSearchParams())).toEqual({
        ok: false,
        error: "Search query must contain at least 3 characters.",
      });

      expect(parseSearchParams(new URLSearchParams("q=ab"))).toEqual({
        ok: false,
        error: "Search query must contain at least 3 characters.",
      });

      expect(
        parseSearchParams(
          new URLSearchParams({ q: "a".repeat(MAX_SEARCH_LENGTH + 1) }),
        ),
      ).toEqual({
        ok: false,
        error: "Search query must not exceed 50 characters.",
      });

      expect(
        parseSearchParams(new URLSearchParams({ q: `#${"a".repeat(51)}` })),
      ).toEqual({
        ok: false,
        error: "Search query must not exceed 50 characters.",
      });
    });

    it("rejects invalid tabs", () => {
      expect(
        parseSearchParams(new URLSearchParams("q=react&tab=communities")),
      ).toEqual({
        ok: false,
        error: "Invalid search tab.",
      });
    });

    it("rejects non-positive, non-integer, leading-zero, or out-of-range pages", () => {
      for (const page of [
        "0",
        "-1",
        "1.5",
        "abc",
        "01",
        String(MAX_PAGE + 1),
      ]) {
        expect(
          parseSearchParams(new URLSearchParams({ q: "react", page })),
        ).toEqual({
          ok: false,
          error: "Page must be a positive integer not exceeding 1000.",
        });
      }
    });
  });

  describe("toPublicUsers", () => {
    it("projects only public user fields", () => {
      const users = [
        {
          name: "Alice",
          username: "alice",
          image: "https://img.clerk.com/alice.png",
          extraField: "secret",
        } as unknown as { name: string; username: string; image: string },
      ];

      expect(toPublicUsers(users)).toEqual([
        {
          name: "Alice",
          username: "alice",
          image: "https://img.clerk.com/alice.png",
        },
      ]);
    });
  });

  describe("toPublicThreads", () => {
    it("filters out threads with null authors and projects public fields", () => {
      const createdAt = new Date("2026-12-20T12:00:00.000Z");

      const result = toPublicThreads([
        {
          publicId: "pub_1",
          text: "Hello world",
          createdAt,
          author: {
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
          },
        },
        {
          publicId: "pub_2",
          text: "Orphan thread",
          createdAt,
          author: null,
        },
      ]);

      expect(result).toEqual([
        {
          publicId: "pub_1",
          text: "Hello world",
          createdAt,
          author: {
            name: "Alice",
            username: "alice",
            image: "https://img.clerk.com/alice.png",
          },
        },
      ]);
    });
  });

  describe("buildTopResultsPage", () => {
    const author = {
      name: "Author",
      username: "author",
      image: "https://img.clerk.com/author.png",
    };

    it("ranks exact, prefix, substring (by position), and non-matching results with @ normalization", () => {
      const older = new Date("2026-12-01T00:00:00.000Z");
      const newer = new Date("2026-12-10T00:00:00.000Z");

      const results = buildTopResultsPage(
        "@react",
        [
          { name: "Learning @react today", username: "mid", image: "" },
          { name: "No match here", username: "none", image: "" },
        ],
        [
          { name: "React Official", username: "react", image: "" },
          { name: "React Dev", username: "react_dev", image: "" },
        ],
        [
          {
            publicId: "t_old",
            text: "Intro to @react",
            createdAt: older,
            author,
          },
          {
            publicId: "t_new",
            text: "Intro to @react",
            createdAt: newer,
            author,
          },
        ],
        1,
      );

      expect(
        results.map((item) =>
          "publicId" in item
            ? `${item.type}:${item.publicId}`
            : `${item.type}:${item.username}`,
        ),
      ).toEqual([
        "usernames:react", // exact match (relevance 0)
        "usernames:react_dev", // prefix match (relevance 1)
        "threads:t_new", // substring pos 9, newer date wins tie-breaker
        "threads:t_old", // substring pos 9, older date
        "people:mid", // substring pos 9, sortDate 0
        "people:none", // non-match (relevance 3)
      ]);
    });

    it("paginates mixed results using PAGE_LIMIT", () => {
      const people = Array.from({ length: PAGE_LIMIT + 3 }, (_, index) => ({
        name: `dev_${String(index).padStart(2, "0")}`,
        username: `dev_${String(index).padStart(2, "0")}`,
        image: "",
      }));

      const page1 = buildTopResultsPage("dev", people, [], [], 1);
      const page2 = buildTopResultsPage("dev", people, [], [], 2);

      expect(page1).toHaveLength(PAGE_LIMIT);
      expect(page2).toHaveLength(3);
      expect(page1[0]).toMatchObject({ type: "people", username: "dev_00" });
      expect(page2[0]).toMatchObject({ type: "people", username: "dev_10" });
    });
  });
});
