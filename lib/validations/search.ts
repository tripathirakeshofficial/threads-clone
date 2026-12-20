export type SearchTab = "top" | "people" | "usernames" | "threads";

export interface SearchUser {
  name: string;
  username: string;
  image: string;
}

export interface SearchThread {
  publicId: string;
  text: string;
  createdAt: string;
  author: SearchUser;
}

export type SearchResult =
  | ({ type: "people" | "usernames" } & SearchUser)
  | ({ type: "threads" } & SearchThread);

export interface SearchResponse {
  tab: SearchTab;
  results: SearchResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  counts: {
    people: number;
    usernames: number;
    threads: number;
  };
  error?: string;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNonNegativeInteger = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

const isPositiveInteger = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;

const isSearchTab = (value: unknown): value is SearchTab =>
  value === "top" ||
  value === "people" ||
  value === "usernames" ||
  value === "threads";

const isSearchUser = (value: unknown): value is SearchUser =>
  isRecord(value) &&
  typeof value.name === "string" &&
  typeof value.username === "string" &&
  typeof value.image === "string";

const isSearchThread = (value: unknown): value is SearchThread =>
  isRecord(value) &&
  typeof value.publicId === "string" &&
  typeof value.text === "string" &&
  typeof value.createdAt === "string" &&
  isSearchUser(value.author);

const isSearchResult = (value: unknown): value is SearchResult => {
  if (!isRecord(value)) {
    return false;
  }

  if (value.type === "people" || value.type === "usernames") {
    return isSearchUser(value);
  }

  if (value.type === "threads") {
    return isSearchThread(value);
  }

  return false;
};

export const isSearchResponse = (value: unknown): value is SearchResponse =>
  isRecord(value) &&
  isSearchTab(value.tab) &&
  Array.isArray(value.results) &&
  value.results.every(isSearchResult) &&
  isNonNegativeInteger(value.total) &&
  isPositiveInteger(value.page) &&
  isPositiveInteger(value.limit) &&
  isNonNegativeInteger(value.totalPages) &&
  isRecord(value.counts) &&
  isNonNegativeInteger(value.counts.people) &&
  isNonNegativeInteger(value.counts.usernames) &&
  isNonNegativeInteger(value.counts.threads) &&
  (value.error === undefined || typeof value.error === "string");
