export interface SearchUser {
  name: string;
  username: string;
  image: string;
}

export interface SearchThread {
  publicId: string;
  text: string;
  createdAt: string;
  author: SearchUser | null;
}

export interface SearchPersonResult extends SearchUser {
  type: "people";
}

export interface SearchUsernameResult extends SearchUser {
  type: "usernames";
}

export interface SearchThreadResult extends SearchThread {
  type: "threads";
}

export type SearchResult =
  | SearchPersonResult
  | SearchUsernameResult
  | SearchThreadResult;

export interface SearchResponse {
  results: SearchResult[];
}

export type SearchCategory = "people" | "usernames" | "threads";
