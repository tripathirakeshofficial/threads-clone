import { describe, expect, it } from "vitest";

import { isRecord, isSearchResponse } from "@/lib/validations/search";

const validUser = {
  name: "Jane Doe",
  username: "janedoe",
  image: "https://example.com/avatar.png",
};

const validResponse = {
  tab: "top" as const,
  results: [
    { type: "people" as const, ...validUser },
    { type: "usernames" as const, ...validUser },
    {
      type: "threads" as const,
      publicId: "thread_123",
      text: "Hello world",
      createdAt: "2026-01-01T00:00:00.000Z",
      author: validUser,
    },
  ],
  total: 3,
  page: 1,
  limit: 10,
  totalPages: 1,
  counts: {
    people: 1,
    usernames: 1,
    threads: 1,
  },
};

describe("isRecord", () => {
  it("returns true only for non-null plain objects", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord(null)).toBe(false);
    expect(isRecord([])).toBe(false);
    expect(isRecord("text")).toBe(false);
  });
});

describe("isSearchResponse", () => {
  it("validates a well-formed SearchResponse with or without error", () => {
    expect(isSearchResponse(validResponse)).toBe(true);
    expect(
      isSearchResponse({ ...validResponse, error: "Partial failure" }),
    ).toBe(true);
  });

  it("rejects invalid tabs, pagination values, result shapes, or error types", () => {
    expect(isSearchResponse({ ...validResponse, tab: "invalid" })).toBe(false);
    expect(isSearchResponse({ ...validResponse, page: 0 })).toBe(false);
    expect(isSearchResponse({ ...validResponse, total: -1 })).toBe(false);
    expect(
      isSearchResponse({
        ...validResponse,
        results: [null],
      }),
    ).toBe(false);
    expect(
      isSearchResponse({
        ...validResponse,
        results: [{ type: "communities" }],
      }),
    ).toBe(false);
    expect(
      isSearchResponse({
        ...validResponse,
        results: [{ type: "threads", publicId: "1" }],
      }),
    ).toBe(false);
    expect(isSearchResponse({ ...validResponse, error: 500 })).toBe(false);
  });
});
