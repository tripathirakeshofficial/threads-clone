import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  searchThreadsMock,
  searchThreadsByRelevanceMock,
  searchUsersByNameMock,
  searchUsersByUsernameMock,
  parseSearchParamsMock,
  toPublicUsersMock,
  toPublicThreadsMock,
  buildTopResultsPageMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  searchThreadsMock: vi.fn(),
  searchThreadsByRelevanceMock: vi.fn(),
  searchUsersByNameMock: vi.fn(),
  searchUsersByUsernameMock: vi.fn(),
  parseSearchParamsMock: vi.fn(),
  toPublicUsersMock: vi.fn(),
  toPublicThreadsMock: vi.fn(),
  buildTopResultsPageMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  searchThreads: searchThreadsMock,
  searchThreadsByRelevance: searchThreadsByRelevanceMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  searchUsersByName: searchUsersByNameMock,
  searchUsersByUsername: searchUsersByUsernameMock,
}));

vi.mock("@/lib/search/search-helpers", () => ({
  PAGE_LIMIT: 10,
  parseSearchParams: parseSearchParamsMock,
  toPublicUsers: toPublicUsersMock,
  toPublicThreads: toPublicThreadsMock,
  buildTopResultsPage: buildTopResultsPageMock,
}));

import { GET } from "@/app/api/users/search/route";

const createRequest = (query = "") =>
  new Request(
    `http://localhost:3000/api/users/search${query ? `?${query}` : ""}`,
  );

describe("app/api/users/search/route", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authMock.mockResolvedValue({ userId: "user_1" });
    parseSearchParamsMock.mockReturnValue({
      ok: true,
      searchTerm: "alice",
      tab: "top",
      requestedPage: 1,
    });

    searchUsersByNameMock.mockResolvedValue({ results: [], total: 0 });
    searchUsersByUsernameMock.mockResolvedValue({ results: [], total: 0 });
    searchThreadsMock.mockResolvedValue({ results: [], total: 0 });
    searchThreadsByRelevanceMock.mockResolvedValue({ results: [], total: 0 });

    toPublicUsersMock.mockImplementation((users: unknown[]) => users);
    toPublicThreadsMock.mockImplementation((threads: unknown[]) => threads);
    buildTopResultsPageMock.mockReturnValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 401 when the user is not authenticated", async () => {
    authMock.mockResolvedValueOnce({ userId: null });

    const response = await GET(createRequest("q=alice&tab=top&page=1"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "Authentication required.",
    });
    expect(parseSearchParamsMock).not.toHaveBeenCalled();
    expect(searchUsersByNameMock).not.toHaveBeenCalled();
    expect(searchUsersByUsernameMock).not.toHaveBeenCalled();
    expect(searchThreadsMock).not.toHaveBeenCalled();
    expect(searchThreadsByRelevanceMock).not.toHaveBeenCalled();
  });

  it("returns 400 when search parameters fail validation", async () => {
    parseSearchParamsMock.mockReturnValueOnce({
      ok: false,
      error: "Search query must be at least 3 characters.",
    });

    const response = await GET(createRequest("q=ab&tab=top"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Search query must be at least 3 characters.",
    });

    const passedParams = parseSearchParamsMock.mock
      .calls[0][0] as URLSearchParams;
    expect(passedParams.get("q")).toBe("ab");
    expect(passedParams.get("tab")).toBe("top");
    expect(searchUsersByNameMock).not.toHaveBeenCalled();
  });

  it("returns merged top results on page 1 without refetching", async () => {
    const rawPeople = [{ _id: "u1", name: "Alice" }];
    const rawUsernames = [{ _id: "u2", username: "alice_dev" }];
    const rawThreads = [{ _id: "t1", text: "Hello Alice" }];

    const publicPeople = [{ name: "Alice", username: "alice", image: "" }];
    const publicUsernames = [
      { name: "Alice Dev", username: "alice_dev", image: "" },
    ];
    const publicThreads = [
      {
        publicId: "th_1",
        text: "Hello Alice",
        createdAt: "2026-12-20T10:00:00.000Z",
        author: { name: "Bob", username: "bob", image: "" },
      },
    ];
    const mergedResults = [{ type: "people", ...publicPeople[0] }];

    searchUsersByNameMock.mockResolvedValueOnce({
      results: rawPeople,
      total: 4,
    });
    searchUsersByUsernameMock.mockResolvedValueOnce({
      results: rawUsernames,
      total: 3,
    });
    searchThreadsByRelevanceMock.mockResolvedValueOnce({
      results: rawThreads,
      total: 5,
    });

    toPublicUsersMock
      .mockReturnValueOnce(publicPeople)
      .mockReturnValueOnce(publicUsernames);
    toPublicThreadsMock.mockReturnValueOnce(publicThreads);
    buildTopResultsPageMock.mockReturnValueOnce(mergedResults);

    const response = await GET(createRequest("q=alice&tab=top&page=1"));

    expect(response.status).toBe(200);
    expect(searchUsersByNameMock).toHaveBeenCalledTimes(1);
    expect(searchUsersByNameMock).toHaveBeenCalledWith("alice", 1, 10);
    expect(searchUsersByUsernameMock).toHaveBeenCalledTimes(1);
    expect(searchUsersByUsernameMock).toHaveBeenCalledWith("alice", 1, 10);
    expect(searchThreadsByRelevanceMock).toHaveBeenCalledTimes(1);
    expect(searchThreadsByRelevanceMock).toHaveBeenCalledWith("alice", 1, 10);
    expect(searchThreadsMock).not.toHaveBeenCalled();

    expect(toPublicUsersMock).toHaveBeenNthCalledWith(1, rawPeople);
    expect(toPublicUsersMock).toHaveBeenNthCalledWith(2, rawUsernames);
    expect(toPublicThreadsMock).toHaveBeenCalledWith(rawThreads);
    expect(buildTopResultsPageMock).toHaveBeenCalledWith(
      "alice",
      publicPeople,
      publicUsernames,
      publicThreads,
      1,
    );

    expect(await response.json()).toEqual({
      tab: "top",
      results: mergedResults,
      total: 12,
      page: 1,
      limit: 10,
      totalPages: 2,
      counts: {
        people: 4,
        usernames: 3,
        threads: 5,
      },
    });
  });

  it("clamps requestedPage and refetches with expanded limit for top tab when page > 1", async () => {
    parseSearchParamsMock.mockReturnValueOnce({
      ok: true,
      searchTerm: "alice",
      tab: "top",
      requestedPage: 5,
    });

    const expandedPeople = [{ name: "Alice 2", username: "alice2", image: "" }];
    const expandedUsernames = [
      { name: "Alice 3", username: "alice3", image: "" },
    ];
    const expandedThreads = [
      {
        publicId: "th_2",
        text: "Page 3 thread",
        createdAt: "2026-12-20T10:00:00.000Z",
        author: { name: "Bob", username: "bob", image: "" },
      },
    ];
    const pageThreeResults = [{ type: "threads", ...expandedThreads[0] }];

    searchUsersByNameMock
      .mockResolvedValueOnce({ results: [], total: 12 })
      .mockResolvedValueOnce({ results: expandedPeople, total: 12 });
    searchUsersByUsernameMock
      .mockResolvedValueOnce({ results: [], total: 8 })
      .mockResolvedValueOnce({ results: expandedUsernames, total: 8 });
    searchThreadsByRelevanceMock
      .mockResolvedValueOnce({ results: [], total: 5 })
      .mockResolvedValueOnce({ results: expandedThreads, total: 5 });

    buildTopResultsPageMock.mockReturnValueOnce(pageThreeResults);

    const response = await GET(createRequest("q=alice&tab=top&page=5"));

    expect(response.status).toBe(200);
    expect(searchUsersByNameMock).toHaveBeenNthCalledWith(1, "alice", 1, 10);
    expect(searchUsersByNameMock).toHaveBeenNthCalledWith(2, "alice", 1, 30);
    expect(searchUsersByUsernameMock).toHaveBeenNthCalledWith(
      1,
      "alice",
      1,
      10,
    );
    expect(searchUsersByUsernameMock).toHaveBeenNthCalledWith(
      2,
      "alice",
      1,
      30,
    );
    expect(searchThreadsByRelevanceMock).toHaveBeenNthCalledWith(
      1,
      "alice",
      1,
      10,
    );
    expect(searchThreadsByRelevanceMock).toHaveBeenNthCalledWith(
      2,
      "alice",
      1,
      30,
    );

    expect(buildTopResultsPageMock).toHaveBeenCalledWith(
      "alice",
      expandedPeople,
      expandedUsernames,
      expandedThreads,
      3,
    );

    expect(await response.json()).toEqual({
      tab: "top",
      results: pageThreeResults,
      total: 25,
      page: 3,
      limit: 10,
      totalPages: 3,
      counts: {
        people: 12,
        usernames: 8,
        threads: 5,
      },
    });
  });

  it("handles zero total results on top tab without triggering a second fetch", async () => {
    parseSearchParamsMock.mockReturnValueOnce({
      ok: true,
      searchTerm: "nobody",
      tab: "top",
      requestedPage: 2,
    });

    const response = await GET(createRequest("q=nobody&tab=top&page=2"));

    expect(response.status).toBe(200);
    expect(searchUsersByNameMock).toHaveBeenCalledTimes(1);
    expect(searchUsersByUsernameMock).toHaveBeenCalledTimes(1);
    expect(searchThreadsByRelevanceMock).toHaveBeenCalledTimes(1);
    expect(buildTopResultsPageMock).toHaveBeenCalledWith(
      "nobody",
      [],
      [],
      [],
      1,
    );

    expect(await response.json()).toEqual({
      tab: "top",
      results: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
      counts: {
        people: 0,
        usernames: 0,
        threads: 0,
      },
    });
  });

  it("queries requestedPage only for the active people tab and tags results", async () => {
    parseSearchParamsMock.mockReturnValueOnce({
      ok: true,
      searchTerm: "alice",
      tab: "people",
      requestedPage: 2,
    });

    const peopleResults = [{ name: "Alice", username: "alice", image: "" }];
    searchUsersByNameMock.mockResolvedValueOnce({
      results: peopleResults,
      total: 15,
    });
    searchUsersByUsernameMock.mockResolvedValueOnce({ results: [], total: 4 });
    searchThreadsMock.mockResolvedValueOnce({ results: [], total: 9 });

    const response = await GET(createRequest("q=alice&tab=people&page=2"));

    expect(response.status).toBe(200);
    expect(searchUsersByNameMock).toHaveBeenCalledTimes(1);
    expect(searchUsersByNameMock).toHaveBeenCalledWith("alice", 2, 10);
    expect(searchUsersByUsernameMock).toHaveBeenCalledWith("alice", 1, 10);
    expect(searchThreadsMock).toHaveBeenCalledWith("alice", 1, 10);
    expect(searchThreadsByRelevanceMock).not.toHaveBeenCalled();
    expect(buildTopResultsPageMock).not.toHaveBeenCalled();

    expect(await response.json()).toEqual({
      tab: "people",
      results: [
        { type: "people", name: "Alice", username: "alice", image: "" },
      ],
      total: 15,
      page: 2,
      limit: 10,
      totalPages: 2,
      counts: {
        people: 15,
        usernames: 4,
        threads: 9,
      },
    });
  });

  it("queries requestedPage only for the active usernames tab and tags results", async () => {
    parseSearchParamsMock.mockReturnValueOnce({
      ok: true,
      searchTerm: "alice",
      tab: "usernames",
      requestedPage: 2,
    });

    const usernameResults = [
      { name: "Alice Dev", username: "alice_dev", image: "" },
    ];
    searchUsersByNameMock.mockResolvedValueOnce({ results: [], total: 3 });
    searchUsersByUsernameMock.mockResolvedValueOnce({
      results: usernameResults,
      total: 11,
    });
    searchThreadsMock.mockResolvedValueOnce({ results: [], total: 7 });

    const response = await GET(createRequest("q=alice&tab=usernames&page=2"));

    expect(response.status).toBe(200);
    expect(searchUsersByNameMock).toHaveBeenCalledWith("alice", 1, 10);
    expect(searchUsersByUsernameMock).toHaveBeenCalledTimes(1);
    expect(searchUsersByUsernameMock).toHaveBeenCalledWith("alice", 2, 10);
    expect(searchThreadsMock).toHaveBeenCalledWith("alice", 1, 10);

    expect(await response.json()).toEqual({
      tab: "usernames",
      results: [
        {
          type: "usernames",
          name: "Alice Dev",
          username: "alice_dev",
          image: "",
        },
      ],
      total: 11,
      page: 2,
      limit: 10,
      totalPages: 2,
      counts: {
        people: 3,
        usernames: 11,
        threads: 7,
      },
    });
  });

  it("queries requestedPage only for the active threads tab and tags results", async () => {
    parseSearchParamsMock.mockReturnValueOnce({
      ok: true,
      searchTerm: "react",
      tab: "threads",
      requestedPage: 2,
    });

    const threadResults = [
      {
        publicId: "th_9",
        text: "React testing",
        createdAt: "2026-12-20T10:00:00.000Z",
        author: { name: "Alice", username: "alice", image: "" },
      },
    ];
    searchUsersByNameMock.mockResolvedValueOnce({ results: [], total: 1 });
    searchUsersByUsernameMock.mockResolvedValueOnce({ results: [], total: 2 });
    searchThreadsMock.mockResolvedValueOnce({
      results: threadResults,
      total: 20,
    });

    const response = await GET(createRequest("q=react&tab=threads&page=2"));

    expect(response.status).toBe(200);
    expect(searchUsersByNameMock).toHaveBeenCalledWith("react", 1, 10);
    expect(searchUsersByUsernameMock).toHaveBeenCalledWith("react", 1, 10);
    expect(searchThreadsMock).toHaveBeenCalledTimes(1);
    expect(searchThreadsMock).toHaveBeenCalledWith("react", 2, 10);
    expect(searchThreadsByRelevanceMock).not.toHaveBeenCalled();

    expect(await response.json()).toEqual({
      tab: "threads",
      results: [{ type: "threads", ...threadResults[0] }],
      total: 20,
      page: 2,
      limit: 10,
      totalPages: 2,
      counts: {
        people: 1,
        usernames: 2,
        threads: 20,
      },
    });
  });

  it.each([
    {
      tab: "people" as const,
      activeMock: searchUsersByNameMock,
      clampedItem: { name: "Clamped Person", username: "clamped", image: "" },
    },
    {
      tab: "usernames" as const,
      activeMock: searchUsersByUsernameMock,
      clampedItem: { name: "Clamped User", username: "clamped_u", image: "" },
    },
    {
      tab: "threads" as const,
      activeMock: searchThreadsMock,
      clampedItem: {
        publicId: "th_clamped",
        text: "Clamped thread",
        createdAt: "2026-12-20T10:00:00.000Z",
        author: { name: "Alice", username: "alice", image: "" },
      },
    },
  ])(
    "refetches the clamped page for $tab when requestedPage exceeds totalPages",
    async ({ tab, activeMock, clampedItem }) => {
      parseSearchParamsMock.mockReturnValueOnce({
        ok: true,
        searchTerm: "alice",
        tab,
        requestedPage: 4,
      });

      activeMock
        .mockResolvedValueOnce({ results: [], total: 15 })
        .mockResolvedValueOnce({ results: [clampedItem], total: 15 });

      const response = await GET(createRequest(`q=alice&tab=${tab}&page=4`));

      expect(response.status).toBe(200);
      expect(activeMock).toHaveBeenCalledTimes(2);
      expect(activeMock).toHaveBeenNthCalledWith(1, "alice", 4, 10);
      expect(activeMock).toHaveBeenNthCalledWith(2, "alice", 2, 10);

      expect(await response.json()).toEqual({
        tab,
        results: [{ type: tab, ...clampedItem }],
        total: 15,
        page: 2,
        limit: 10,
        totalPages: 2,
        counts: {
          people: tab === "people" ? 15 : 0,
          usernames: tab === "usernames" ? 15 : 0,
          threads: tab === "threads" ? 15 : 0,
        },
      });
    },
  );

  it("refetches page 1 when a category tab has zero results and requestedPage > 1", async () => {
    parseSearchParamsMock.mockReturnValueOnce({
      ok: true,
      searchTerm: "missing",
      tab: "threads",
      requestedPage: 3,
    });

    searchThreadsMock
      .mockResolvedValueOnce({ results: [], total: 0 })
      .mockResolvedValueOnce({ results: [], total: 0 });

    const response = await GET(createRequest("q=missing&tab=threads&page=3"));

    expect(response.status).toBe(200);
    expect(searchThreadsMock).toHaveBeenCalledTimes(2);
    expect(searchThreadsMock).toHaveBeenNthCalledWith(1, "missing", 3, 10);
    expect(searchThreadsMock).toHaveBeenNthCalledWith(2, "missing", 1, 10);

    expect(await response.json()).toEqual({
      tab: "threads",
      results: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
      counts: {
        people: 0,
        usernames: 0,
        threads: 0,
      },
    });
  });

  it("logs and returns 500 when an unexpected error occurs", async () => {
    const error = new Error("Database connection lost");
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    searchUsersByNameMock.mockRejectedValueOnce(error);

    const response = await GET(createRequest("q=alice&tab=top&page=1"));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Unable to complete search. Please try again.",
    });
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Unified search failed:",
      error,
    );
  });
});
