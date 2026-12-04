import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import {
  searchThreads,
  searchThreadsByRelevance,
} from "@/database/actions/thread.actions";
import {
  searchUsersByName,
  searchUsersByUsername,
} from "@/database/actions/user.actions";

const MIN_SEARCH_LENGTH = 3;
const MAX_SEARCH_LENGTH = 50;
const PAGE_LIMIT = 10;
const MAX_PAGE = 1000;

type SearchTab = "top" | "people" | "usernames" | "threads";

interface SearchUser {
  name: string;
  username: string;
  image: string;
}

interface SearchThread {
  publicId: string;
  text: string;
  createdAt: Date;
  author: SearchUser;
}

interface RankedResult {
  type: "people" | "usernames" | "threads";
  relevance: number;
  position: number;
  sortDate: number;
  sortText: string;
  data: SearchUser | SearchThread;
}

const VALID_TABS: SearchTab[] = ["top", "people", "usernames", "threads"];

const parsePageNumber = (value: string | null): number | null => {
  if (value === null) {
    return 1;
  }

  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const page = Number(value);

  return Number.isSafeInteger(page) && page <= MAX_PAGE ? page : null;
};

// Normalize an optional @ prefix for username relevance comparisons.
const normalizeUsernameSearchTerm = (searchTerm: string): string =>
  searchTerm.trim().replace(/^@/, "");

// Calculate match priority and position consistently across result types.
const getMatchRelevance = (
  value: string,
  searchTerm: string,
): { relevance: number; position: number } => {
  const normalizedValue = value.toLocaleLowerCase();
  const normalizedTerm = searchTerm.toLocaleLowerCase();
  const position = normalizedValue.indexOf(normalizedTerm);

  if (normalizedValue === normalizedTerm) {
    return { relevance: 0, position: 0 };
  }

  if (position === 0) {
    return { relevance: 1, position: 0 };
  }

  return { relevance: 2, position };
};

// Rank mixed results consistently, with deterministic tie-breakers.
const sortTopResults = (results: RankedResult[]): RankedResult[] =>
  results.sort(
    (a, b) =>
      a.relevance - b.relevance ||
      a.position - b.position ||
      b.sortDate - a.sortDate ||
      a.type.localeCompare(b.type) ||
      a.sortText.localeCompare(b.sortText),
  );

export async function GET(request: Request) {
  try {
    // Require an authenticated Clerk session.
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    // Read and validate search parameters.
    const { searchParams } = new URL(request.url);
    const searchTerm = searchParams.get("q")?.trim() ?? "";

    if (searchTerm.length < MIN_SEARCH_LENGTH) {
      return NextResponse.json(
        { error: "Search query must contain at least 3 characters." },
        { status: 400 },
      );
    }

    if (searchTerm.length > MAX_SEARCH_LENGTH) {
      return NextResponse.json(
        { error: "Search query must not exceed 50 characters." },
        { status: 400 },
      );
    }

    const tabValue = searchParams.get("tab") ?? "top";

    if (!VALID_TABS.includes(tabValue as SearchTab)) {
      return NextResponse.json(
        { error: "Invalid search tab." },
        { status: 400 },
      );
    }

    const tab = tabValue as SearchTab;
    const requestedPage = parsePageNumber(searchParams.get("page"));

    if (requestedPage === null) {
      return NextResponse.json(
        { error: "Page must be a positive integer not exceeding 1000." },
        { status: 400 },
      );
    }

    // Top initially fetches only one page to determine the total result count.
    // Category tabs use their requested page directly.
    const initialPage = tab === "top" ? 1 : requestedPage;

    const [initialPeople, initialUsernames, initialThreads] = await Promise.all(
      [
        searchUsersByName(searchTerm, initialPage, PAGE_LIMIT),
        searchUsersByUsername(searchTerm, initialPage, PAGE_LIMIT),
        tab === "top"
          ? searchThreadsByRelevance(searchTerm, 1, PAGE_LIMIT)
          : searchThreads(searchTerm, requestedPage, PAGE_LIMIT),
      ],
    );

    let people = initialPeople;
    let usernames = initialUsernames;
    let threads = initialThreads;

    const counts = {
      people: people.total,
      usernames: usernames.total,
      threads: threads.total,
    };

    const total =
      tab === "top"
        ? counts.people + counts.usernames + counts.threads
        : counts[tab];

    const totalPages = Math.ceil(total / PAGE_LIMIT);

    // Correct out-of-range requests to the last available page.
    // Empty result sets always use page 1.
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);

    if (tab === "top") {
      // Fetch additional candidates only when the requested page needs them.
      if (page > 1) {
        const resultLimit = page * PAGE_LIMIT;

        [people, usernames, threads] = await Promise.all([
          searchUsersByName(searchTerm, 1, resultLimit),
          searchUsersByUsername(searchTerm, 1, resultLimit),
          searchThreadsByRelevance(searchTerm, 1, resultLimit),
        ]);
      }
    } else if (page !== requestedPage) {
      // Re-fetch the selected category using the corrected page.
      switch (tab) {
        case "people":
          people = await searchUsersByName(searchTerm, page, PAGE_LIMIT);
          break;

        case "usernames":
          usernames = await searchUsersByUsername(searchTerm, page, PAGE_LIMIT);
          break;

        case "threads":
          threads = await searchThreads(searchTerm, page, PAGE_LIMIT);
          break;
      }
    }

    const publicPeople = people.results.map((person) => ({
      name: person.name,
      username: person.username,
      image: person.image,
    }));

    const publicUsernames = usernames.results.map((person) => ({
      name: person.name,
      username: person.username,
      image: person.image,
    }));

    const publicThreads: SearchThread[] = threads.results
      .filter((thread) => thread.author !== null)
      .map((thread) => ({
        publicId: thread.publicId,
        text: thread.text,
        createdAt: thread.createdAt,
        author: {
          name: thread.author!.name,
          username: thread.author!.username,
          image: thread.author!.image,
        },
      }));

    if (tab === "top") {
      const usernameSearchTerm = normalizeUsernameSearchTerm(searchTerm);

      const rankedResults: RankedResult[] = [
        ...publicPeople.map((person) => {
          const match = getMatchRelevance(person.name, searchTerm);

          return {
            type: "people" as const,
            ...match,
            sortDate: 0,
            sortText: person.username,
            data: person,
          };
        }),
        ...publicUsernames.map((person) => {
          const match = getMatchRelevance(person.username, usernameSearchTerm);

          return {
            type: "usernames" as const,
            ...match,
            sortDate: 0,
            sortText: person.username,
            data: person,
          };
        }),
        ...publicThreads.map((thread) => {
          const match = getMatchRelevance(thread.text, searchTerm);

          return {
            type: "threads" as const,
            ...match,
            sortDate: new Date(thread.createdAt).getTime(),
            sortText: thread.publicId,
            data: thread,
          };
        }),
      ];

      const sortedResults = sortTopResults(rankedResults);
      const startIndex = (page - 1) * PAGE_LIMIT;

      return NextResponse.json({
        tab,
        results: sortedResults
          .slice(startIndex, startIndex + PAGE_LIMIT)
          .map(({ type, data }) => ({ type, ...data })),
        total,
        page,
        limit: PAGE_LIMIT,
        totalPages,
        counts,
      });
    }

    const categoryResults = {
      people: {
        results: publicPeople,
        total: people.total,
      },
      usernames: {
        results: publicUsernames,
        total: usernames.total,
      },
      threads: {
        results: publicThreads,
        total: threads.total,
      },
    };

    const selectedResults = categoryResults[tab];

    return NextResponse.json({
      tab,
      results: selectedResults.results.map((result) => ({
        type: tab,
        ...result,
      })),
      total: selectedResults.total,
      page,
      limit: PAGE_LIMIT,
      totalPages,
      counts,
    });
  } catch (error) {
    console.error("Unified search failed:", error);

    return NextResponse.json(
      { error: "Unable to complete search. Please try again." },
      { status: 500 },
    );
  }
}
