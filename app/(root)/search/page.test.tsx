import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { searchResultsMock } = vi.hoisted(() => ({
  searchResultsMock: vi.fn(),
}));

vi.mock("@/components/search/SearchResults", () => ({
  default: searchResultsMock,
}));

import SearchPage from "@/app/(root)/search/page";

describe("app/(root)/search/page", () => {
  beforeEach(() => {
    searchResultsMock.mockImplementation(() => (
      <div data-testid="search-results" />
    ));
  });

  it("uses default query, tab, and page when searchParams are empty", async () => {
    render(await SearchPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole("heading", { level: 1, name: "Search" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("search-results")).toBeInTheDocument();
    expect(searchResultsMock.mock.calls[0][0]).toEqual({
      initialQuery: "",
      initialTab: "top",
      initialPage: 1,
    });
  });

  it.each(["top", "people", "usernames", "threads"] as const)(
    "passes valid tab %s through to SearchResults",
    async (tab) => {
      render(
        await SearchPage({
          searchParams: Promise.resolve({ q: "alice", tab, page: "3" }),
        }),
      );

      expect(searchResultsMock.mock.calls[0][0]).toEqual({
        initialQuery: "alice",
        initialTab: tab,
        initialPage: 3,
      });
    },
  );

  it("falls back to top tab and empty query for invalid tab or non-string q", async () => {
    render(
      await SearchPage({
        searchParams: Promise.resolve({
          q: ["alice"] as unknown as string,
          tab: "communities",
          page: "1000",
        }),
      }),
    );

    expect(searchResultsMock.mock.calls[0][0]).toEqual({
      initialQuery: "",
      initialTab: "top",
      initialPage: 1000,
    });
  });

  it.each(["0", "-1", "1001", "1.5", "abc", ""])(
    "falls back to page 1 for invalid page param %j",
    async (page) => {
      render(
        await SearchPage({
          searchParams: Promise.resolve({ q: "react", page }),
        }),
      );

      expect(searchResultsMock.mock.calls[0][0]).toEqual({
        initialQuery: "react",
        initialTab: "top",
        initialPage: 1,
      });
    },
  );
});
