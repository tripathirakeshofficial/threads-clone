import { describe, expect, it } from "vitest";

import {
  CommunityListValidation,
  CommunityValidation,
} from "@/lib/validations/community";

describe("CommunityValidation", () => {
  it("applies defaults and trims valid input", () => {
    const result = CommunityValidation.safeParse({
      name: "  TypeScript Devs  ",
      visibility: "public",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: "TypeScript Devs",
        description: "",
        image: "",
        rules: [],
        visibility: "public",
      });
    }
  });

  it("accepts a valid image URL and up to 10 rules", () => {
    const result = CommunityValidation.safeParse({
      name: "Next.js Builders",
      description: "  Share app router patterns  ",
      image: "https://example.com/banner.png",
      rules: ["  Be respectful  ", "Stay on topic"],
      visibility: "private",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rules).toEqual(["Be respectful", "Stay on topic"]);
    }
  });

  it("rejects short names, invalid URLs, too many rules, and unknown keys", () => {
    expect(
      CommunityValidation.safeParse({ name: "ab", visibility: "public" })
        .success,
    ).toBe(false);

    expect(
      CommunityValidation.safeParse({
        name: "Valid Name",
        image: "not-a-url",
        visibility: "public",
      }).success,
    ).toBe(false);

    expect(
      CommunityValidation.safeParse({
        name: "Valid Name",
        rules: Array.from({ length: 11 }, (_, i) => `Rule ${i + 1}`),
        visibility: "public",
      }).success,
    ).toBe(false);

    expect(
      CommunityValidation.safeParse({
        name: "Valid Name",
        visibility: "public",
        extraField: "disallowed",
      }).success,
    ).toBe(false);
  });
});

describe("CommunityListValidation", () => {
  it("applies default pagination and trims searchTerm", () => {
    const result = CommunityListValidation.safeParse({
      searchTerm: "  react  ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        page: 1,
        limit: 12,
        searchTerm: "react",
      });
    }
  });

  it("rejects out-of-bounds pagination, floats, and unknown keys", () => {
    expect(CommunityListValidation.safeParse({ page: 0 }).success).toBe(false);
    expect(CommunityListValidation.safeParse({ page: 1.5 }).success).toBe(
      false,
    );
    expect(CommunityListValidation.safeParse({ limit: 51 }).success).toBe(
      false,
    );
    expect(CommunityListValidation.safeParse({ unknown: true }).success).toBe(
      false,
    );
  });
});
