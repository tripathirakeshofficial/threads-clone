import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MIN_SEARCH_LENGTH,
  useSearchAutocomplete,
} from "@/hooks/useSearchAutocomplete";
import type {
  SearchPersonResult,
  SearchResult,
  SearchThreadResult,
  SearchUsernameResult,
} from "@/types/search";

const createJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

const createDeferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
};

const makePeople = (count: number): SearchPersonResult[] =>
  Array.from({ length: count }, (_, index) => ({
    type: "people",
    name: `Person ${index + 1}`,
    username: `person_${index + 1}`,
    image: "",
  }));

const makeUsernames = (count: number): SearchUsernameResult[] =>
  Array.from({ length: count }, (_, index) => ({
    type: "usernames",
    name: `User ${index + 1}`,
    username: `user_${index + 1}`,
    image: "",
  }));

const makeThreads = (count: number): SearchThreadResult[] =>
  Array.from({ length: count }, (_, index) => ({
    type: "threads",
    publicId: `th_${index + 1}`,
    text: `Thread ${index + 1}`,
    createdAt: "2026-12-20T10:00:00.000Z",
    author: {
      name: "Alice",
      username: "alice",
      image: "",
    },
  }));

const mockResultsByTab = (
  byTab: Partial<Record<"people" | "usernames" | "threads", SearchResult[]>>,
) => {
  return (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    const tab = url.searchParams.get("tab") as
      | "people"
      | "usernames"
      | "threads";
    return Promise.resolve(createJsonResponse({ results: byTab[tab] ?? [] }));
  };
};

describe("hooks/useSearchAutocomplete", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("exports the expected minimum search length", () => {
    expect(MIN_SEARCH_LENGTH).toBe(3);
  });

  it("stays idle and skips fetching below MIN_SEARCH_LENGTH after trimming", async () => {
    const { result, rerender } = renderHook(
      ({ term }) => useSearchAutocomplete(term),
      { initialProps: { term: "" } },
    );

    expect(result.current.normalizedSearchTerm).toBe("");
    expect(result.current.canSearch).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasResults).toBe(false);
    expect(result.current.error).toBe("");

    rerender({ term: "  ab  " });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(result.current.normalizedSearchTerm).toBe("ab");
    expect(result.current.canSearch).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sets loading immediately, debounces rapid input, fetches all categories, and caps each at 5 results", async () => {
    fetchMock.mockImplementation(
      mockResultsByTab({
        people: makePeople(7),
        usernames: makeUsernames(6),
        threads: makeThreads(6),
      }),
    );

    const { result, rerender } = renderHook(
      ({ term }) => useSearchAutocomplete(term),
      { initialProps: { term: "  nex" } },
    );

    expect(result.current.canSearch).toBe(true);
    expect(result.current.isLoading).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    rerender({ term: "  next js  " });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);

    const requestedUrls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(requestedUrls).toEqual([
      "/api/users/search?q=next+js&tab=people",
      "/api/users/search?q=next+js&tab=usernames",
      "/api/users/search?q=next+js&tab=threads",
    ]);

    for (const [, init] of fetchMock.mock.calls) {
      expect(init.cache).toBe("no-store");
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.hasResults).toBe(true);
    expect(result.current.people).toHaveLength(5);
    expect(result.current.usernames).toHaveLength(5);
    expect(result.current.threads).toHaveLength(5);
  });

  it("renders partial results without error when only some categories fail", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      const tab = url.searchParams.get("tab");

      if (tab === "people") {
        return Promise.resolve(
          createJsonResponse({ error: "People search failed" }, 500),
        );
      }

      if (tab === "usernames") {
        return Promise.reject(new Error("Network error"));
      }

      return Promise.resolve(createJsonResponse({ results: makeThreads(2) }));
    });

    const { result } = renderHook(() => useSearchAutocomplete("react"));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.hasResults).toBe(true);
    expect(result.current.people).toEqual([]);
    expect(result.current.usernames).toEqual([]);
    expect(result.current.threads).toHaveLength(2);
  });

  it("surfaces the server error when all categories fail and recovers on retry", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        createJsonResponse({ error: "Rate limit exceeded." }, 429),
      ),
    );

    const { result } = renderHook(() => useSearchAutocomplete("alice"));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasResults).toBe(false);
    expect(result.current.error).toBe("Rate limit exceeded.");

    fetchMock.mockImplementation(
      mockResultsByTab({
        people: makePeople(1),
      }),
    );

    act(() => {
      result.current.retry();
    });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBe("");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.people).toHaveLength(1);
    expect(result.current.hasResults).toBe(true);
  });

  it("falls back to generic error messages for non-JSON, malformed, invalid-shape, and non-Error failures", async () => {
    // Missing content-type header on error response
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 500 })),
    );

    const { result } = renderHook(() => useSearchAutocomplete("query"));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.error).toBe("Unable to search. Please try again.");

    // Non-string error field on error response
    fetchMock.mockImplementation(() =>
      Promise.resolve(createJsonResponse({ error: 500 }, 500)),
    );
    act(() => {
      result.current.retry();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.error).toBe("Unable to search. Please try again.");

    // Non-JSON content-type on 200 response
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response("plain text", {
          status: 200,
          headers: { "content-type": "text/plain" },
        }),
      ),
    );
    act(() => {
      result.current.retry();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.error).toBe("Received an invalid search response.");

    // Invalid JSON body on 200 JSON response
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response("{invalid-json", {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    act(() => {
      result.current.retry();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.error).toBe("Received an invalid search response.");

    // Missing results array on 200 JSON response
    fetchMock.mockImplementation(() =>
      Promise.resolve(createJsonResponse({ items: [] }, 200)),
    );
    act(() => {
      result.current.retry();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.error).toBe("Received an invalid search response.");

    // Non-Error rejection
    fetchMock.mockImplementation(() => Promise.reject("boom"));
    act(() => {
      result.current.retry();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.error).toBe(
      "Something went wrong. Please try again.",
    );
    expect(result.current.isLoading).toBe(false);
  });

  it("ignores AbortError rejections without surfacing an error message", async () => {
    fetchMock.mockImplementation(() => {
      const abortError = new Error("Aborted");
      abortError.name = "AbortError";
      return Promise.reject(abortError);
    });

    const { result } = renderHook(() => useSearchAutocomplete("alice"));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(result.current.error).toBe("");
    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasResults).toBe(false);
  });

  it("aborts in-flight requests on term change, ignores late responses, and clears state when shortened", async () => {
    const staleDeferreds = [
      createDeferred<Response>(),
      createDeferred<Response>(),
      createDeferred<Response>(),
    ];
    const signals: AbortSignal[] = [];

    let callIndex = 0;
    fetchMock.mockImplementation(
      (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.signal) {
          signals.push(init.signal);
        }

        const url = new URL(String(input), "http://localhost");
        if (url.searchParams.get("q") === "alice") {
          return staleDeferreds[callIndex++].promise;
        }

        return mockResultsByTab({
          people: makePeople(1),
        })(input);
      },
    );

    const { result, rerender } = renderHook(
      ({ term }) => useSearchAutocomplete(term),
      { initialProps: { term: "alice" } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(signals.every((signal) => !signal.aborted)).toBe(true);

    rerender({ term: "bob" });
    expect(signals.every((signal) => signal.aborted)).toBe(true);

    await act(async () => {
      staleDeferreds[0].resolve(createJsonResponse({ results: makePeople(3) }));
      staleDeferreds[1].resolve(
        createJsonResponse({ results: makeUsernames(1) }),
      );
      staleDeferreds[2].resolve(
        createJsonResponse({ results: makeThreads(1) }),
      );
      await Promise.resolve();
    });
    expect(result.current.people).toEqual([]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.people).toHaveLength(1);
    expect(result.current.usernames).toEqual([]);
    expect(result.current.threads).toEqual([]);
    expect(result.current.isLoading).toBe(false);

    // Shortening below MIN_SEARCH_LENGTH clears results and error state
    rerender({ term: "bo" });
    expect(result.current.canSearch).toBe(false);
    expect(result.current.hasResults).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.isLoading).toBe(false);
  });

  it("clears pending timer and aborts in-flight fetch on unmount", async () => {
    const firstRender = renderHook(() => useSearchAutocomplete("alice"));
    firstRender.unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    const pending = createDeferred<Response>();
    let capturedSignal: AbortSignal | undefined;
    fetchMock.mockImplementation(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedSignal = init?.signal as AbortSignal | undefined;
        return pending.promise;
      },
    );

    const secondRender = renderHook(() => useSearchAutocomplete("react"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(capturedSignal?.aborted).toBe(false);

    secondRender.unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it("clears results, error, and loading state when reset is called", async () => {
    fetchMock.mockImplementation(
      mockResultsByTab({
        people: makePeople(1),
      }),
    );

    const { result } = renderHook(() => useSearchAutocomplete("alice"));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.hasResults).toBe(true);

    act(() => {
      result.current.reset();
    });

    expect(result.current.people).toEqual([]);
    expect(result.current.usernames).toEqual([]);
    expect(result.current.threads).toEqual([]);
    expect(result.current.hasResults).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.isLoading).toBe(false);
    expect(result.current.normalizedSearchTerm).toBe("alice");
  });
});
