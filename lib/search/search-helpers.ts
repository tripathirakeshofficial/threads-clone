export const MIN_SEARCH_LENGTH = 3;
export const MAX_SEARCH_LENGTH = 50;
export const PAGE_LIMIT = 10;
export const MAX_PAGE = 1000;

export type SearchTab = "top" | "people" | "usernames" | "threads";

export interface SearchUser {
  name: string;
  username: string;
  image: string;
}

export interface SearchThread {
  publicId: string;
  text: string;
  createdAt: Date;
  author: SearchUser;
}

interface RawThreadResult {
  publicId: string;
  text: string;
  createdAt: Date;
  author: SearchUser | null;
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
const HASHTAG_QUERY_PATTERN = /^#([a-zA-Z0-9_]{1,50})$/;

export const parseHashtagSearchTerm = (searchTerm: string): string | null => {
  const match = searchTerm.trim().match(HASHTAG_QUERY_PATTERN);

  return match ? match[1].toLowerCase() : null;
};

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

export type ParsedSearchParams =
  | {
      ok: true;
      searchTerm: string;
      tab: SearchTab;
      requestedPage: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Parses and validates query string parameters for the unified search endpoint.
 */
export const parseSearchParams = (
  searchParams: URLSearchParams,
): ParsedSearchParams => {
  const searchTerm = searchParams.get("q")?.trim() ?? "";
  const isHashtagQuery = parseHashtagSearchTerm(searchTerm) !== null;

  if (!isHashtagQuery && searchTerm.length < MIN_SEARCH_LENGTH) {
    return {
      ok: false,
      error: "Search query must contain at least 3 characters.",
    };
  }

  if (!isHashtagQuery && searchTerm.length > MAX_SEARCH_LENGTH) {
    return {
      ok: false,
      error: "Search query must not exceed 50 characters.",
    };
  }

  const tabValue = searchParams.get("tab") ?? "top";

  if (!VALID_TABS.includes(tabValue as SearchTab)) {
    return { ok: false, error: "Invalid search tab." };
  }

  const requestedPage = parsePageNumber(searchParams.get("page"));

  if (requestedPage === null) {
    return {
      ok: false,
      error: "Page must be a positive integer not exceeding 1000.",
    };
  }

  return {
    ok: true,
    searchTerm,
    tab: tabValue as SearchTab,
    requestedPage,
  };
};

export const toPublicUsers = (users: SearchUser[]): SearchUser[] =>
  users.map((person) => ({
    name: person.name,
    username: person.username,
    image: person.image,
  }));

export const toPublicThreads = (threads: RawThreadResult[]): SearchThread[] =>
  threads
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

  if (position === -1) {
    return { relevance: 3, position: Number.MAX_SAFE_INTEGER };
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

/**
 * Merges, ranks, and paginates mixed people, username, and thread results for the "top" tab.
 */
export const buildTopResultsPage = (
  searchTerm: string,
  people: SearchUser[],
  usernames: SearchUser[],
  threads: SearchThread[],
  page: number,
) => {
  const usernameSearchTerm = normalizeUsernameSearchTerm(searchTerm);

  const rankedResults: RankedResult[] = [
    ...people.map((person) => ({
      type: "people" as const,
      ...getMatchRelevance(person.name, searchTerm),
      sortDate: 0,
      sortText: person.username,
      data: person,
    })),
    ...usernames.map((person) => ({
      type: "usernames" as const,
      ...getMatchRelevance(person.username, usernameSearchTerm),
      sortDate: 0,
      sortText: person.username,
      data: person,
    })),
    ...threads.map((thread) => ({
      type: "threads" as const,
      ...getMatchRelevance(thread.text, searchTerm),
      sortDate: new Date(thread.createdAt).getTime(),
      sortText: thread.publicId,
      data: thread,
    })),
  ];

  const sortedResults = sortTopResults(rankedResults);
  const startIndex = (page - 1) * PAGE_LIMIT;

  return sortedResults
    .slice(startIndex, startIndex + PAGE_LIMIT)
    .map(({ type, data }) => ({ type, ...data }));
};
