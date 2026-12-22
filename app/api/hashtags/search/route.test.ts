import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, searchHashtagsMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  searchHashtagsMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database/actions/hashtag-search.actions", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/database/actions/hashtag-search.actions")
    >();
  return {
    ...actual,
    searchHashtags: searchHashtagsMock,
  };
});

import { GET } from "@/app/api/hashtags/search/route";
import {
  DEFAULT_HASHTAG_LIMIT,
  MAX_HASHTAG_SEARCH_LENGTH,
} from "@/database/actions/hashtag-search.actions";

describe("app/api/hashtags/search/route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when the user is unauthenticated", async () => {
    authMock.mockResolvedValue({ userId: null });

    const response = await GET(
      new Request("http://localhost:3000/api/hashtags/search?q=nex"),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "Authentication required.",
    });
    expect(searchHashtagsMock).not.toHaveBeenCalled();
  });

  it("returns 400 for missing, short, overlong, or invalid hashtag queries", async () => {
    authMock.mockResolvedValue({ userId: "clerk_123" });

    const badQueries = [
      "",
      "q=ab",
      "q=bad-tag",
      `q=${"a".repeat(MAX_HASHTAG_SEARCH_LENGTH + 1)}`,
    ];

    for (const qs of badQueries) {
      const url = qs
        ? `http://localhost:3000/api/hashtags/search?${qs}`
        : "http://localhost:3000/api/hashtags/search";
      const response = await GET(new Request(url));

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "Hashtag query must be 3-50 letters, numbers, or underscores.",
      });
    }

    expect(searchHashtagsMock).not.toHaveBeenCalled();
  });

  it("returns 200 with matching hashtags for a valid query", async () => {
    authMock.mockResolvedValue({ userId: "clerk_123" });
    searchHashtagsMock.mockResolvedValue([
      { tag: "nextjs", count: 4 },
      { tag: "nextauth", count: 1 },
    ]);

    const response = await GET(
      new Request(
        `http://localhost:3000/api/hashtags/search?q=${encodeURIComponent("#Nex")}`,
      ),
    );

    expect(searchHashtagsMock).toHaveBeenCalledWith(
      "nex",
      DEFAULT_HASHTAG_LIMIT,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      hashtags: [
        { tag: "nextjs", count: 4 },
        { tag: "nextauth", count: 1 },
      ],
    });
  });

  it("returns 500 and logs an error when hashtag search throws", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    authMock.mockResolvedValue({ userId: "clerk_123" });
    searchHashtagsMock.mockRejectedValue(new Error("DB error"));

    const response = await GET(
      new Request("http://localhost:3000/api/hashtags/search?q=nex"),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Unable to search hashtags. Please try again.",
    });
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Hashtag search failed:",
      expect.any(Error),
    );

    consoleErrorSpy.mockRestore();
  });
});
