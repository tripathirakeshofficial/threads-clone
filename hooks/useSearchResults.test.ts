import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  useSearchResults,
} from "@/hooks/useSearchResults";
import type { SearchResponse, SearchTab } from "@/lib/validations/search";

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

const buildSearchResponse = (
  overrides: Partial<SearchResponse> = {},
): SearchResponse => ({
  tab: "top",
  results: [
    {
      type: "people",
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
  ],
  total: 1,
  page: 1,
  limit: 10,
  totalPages: 1,
  counts: {
    people: 1,
    usernames: 0,
    threads: 0,
  },
  ...overrides,
});

describe("hooks/useSearchResults", () => {
  const fetchMock = vi.fn();
  let replaceStateSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.history.replaceState(null, "", "/search");
    fetchMock.mockReset();
    fetchMock.mockImplementation(() =>
      Promise.resolve(createJsonResponse(buildSearchResponse())),
    );
    vi.stubGlobal("fetch", fetchMock);
    replaceStateSpy = vi.spyOn(window.history, "replaceState");
  });

  afterEach(() => {
    replaceStateSpy.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("exports the expected search length constants", () => {
    expect(MIN_SEARCH_LENGTH).toBe(3);
    expect(MAX_SEARCH_LENGTH).toBe(50);
  });

  it("uses idle defaults when no initial query is provided and updates URL to /search", () => {
    window.history.replaceState({ source: "init" }, "", "/");
    replaceStateSpy.mockClear();

    const { result } = renderHook(() => useSearchResults({}));

    expect(result.current.searchTerm).toBe("");
    expect(result.current.activeTab).toBe("top");
    expect(result.current.canSearch).toBe(false);
    expect(result.current.searchResults).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();

    expect(replaceStateSpy).toHaveBeenCalledTimes(1);
    expect(replaceStateSpy).toHaveBeenCalledWith(
      { source: "init" },
      "",
      "/search",
    );
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      "/search",
    );
  });

  it("skips redundant replaceState when the current URL already matches", async () => {
    window.history.replaceState(null, "", "/search?q=alice");
    replaceStateSpy.mockClear();

    const { result } = renderHook(() =>
      useSearchResults({ initialQuery: "alice" }),
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(replaceStateSpy).not.toHaveBeenCalled();
  });

  it("loads results immediately for valid initial params and syncs URL to the returned page", async () => {
    const deferred = createDeferred<Response>();
    fetchMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() =>
      useSearchResults({
        initialQuery: "  alice  ",
        initialTab: "threads",
        initialPage: 5,
      }),
    );

    expect(result.current.searchTerm).toBe("  alice  ");
    expect(result.current.activeTab).toBe("threads");
    expect(result.current.canSearch).toBe(true);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.searchResults).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/users/search?q=alice&tab=threads&page=5");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      "/search?q=alice&tab=threads&page=5",
    );

    const serverResponse = buildSearchResponse({
      tab: "threads",
      page: 2,
      totalPages: 2,
    });
    await act(async () => {
      deferred.resolve(createJsonResponse(serverResponse));
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.searchResults).toEqual(serverResponse);
    expect(result.current.error).toBe("");
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      "/search?q=alice&tab=threads&page=2",
    );
  });

  it("debounces typing, skips unchanged trimmed queries, and clears immediately below MIN_SEARCH_LENGTH", async () => {
    vi.useFakeTimers();

    const { result } = renderHook(() => useSearchResults({}));

    act(() => {
      result.current.handleSearchChange("  nex");
    });
    expect(result.current.searchTerm).toBe("  nex");
    expect(result.current.canSearch).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => {
      result.current.handleSearchChange("  next js  ");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/users/search?q=next+js&tab=top&page=1",
      expect.any(Object),
    );
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      "/search?q=next+js",
    );

    // Extra whitespace without changing the trimmed query does not refetch
    act(() => {
      result.current.handleSearchChange("next js   ");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Shortening below MIN_SEARCH_LENGTH clears results immediately without waiting for debounce
    act(() => {
      result.current.handleSearchChange("ab");
    });
    expect(result.current.canSearch).toBe(false);
    expect(result.current.searchResults).toBeNull();
    expect(result.current.error).toBe("");
    expect(result.current.isLoading).toBe(false);
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      "/search?q=ab",
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("submits immediately (canceling pending debounce) and refetches on repeat submit", async () => {
    vi.useFakeTimers();

    const { result } = renderHook(() => useSearchResults({}));

    act(() => {
      result.current.handleSearchChange("  react  ");
    });
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => {
      result.current.handleSearchSubmit();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/users/search?q=react&tab=top&page=1",
      expect.any(Object),
    );

    // Pending debounce timer was cleared when debouncedQuery caught up
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Move to page 2, then submit again -> resets to page 1 and forces refetch
    act(() => {
      result.current.handlePageChange(2);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/users/search?q=react&tab=top&page=2",
      expect.any(Object),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.isLoading).toBe(false);

    act(() => {
      result.current.handleSearchSubmit();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/users/search?q=react&tab=top&page=1",
      expect.any(Object),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.isLoading).toBe(false);
  });

  it("changes tabs (resetting page to 1) and changes pages", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      const tab = (url.searchParams.get("tab") ?? "top") as SearchTab;
      const page = Number(url.searchParams.get("page") ?? "1");

      return Promise.resolve(
        createJsonResponse(
          buildSearchResponse({
            tab,
            page,
            totalPages: Math.max(page, 3),
          }),
        ),
      );
    });

    const { result } = renderHook(() =>
      useSearchResults({ initialQuery: "alice" }),
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      result.current.handlePageChange(3);
    });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/users/search?q=alice&tab=top&page=3",
        expect.any(Object),
      );
      expect(result.current.isLoading).toBe(false);
      expect(`${window.location.pathname}${window.location.search}`).toBe(
        "/search?q=alice&page=3",
      );
    });

    act(() => {
      result.current.handleTabChange("people");
    });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/users/search?q=alice&tab=people&page=1",
        expect.any(Object),
      );
      expect(result.current.isLoading).toBe(false);
      expect(result.current.activeTab).toBe("people");
      expect(`${window.location.pathname}${window.location.search}`).toBe(
        "/search?q=alice&tab=people",
      );
    });
  });

  it("restores state on popstate with tab and page validation and cleans up on unmount", async () => {
    const { result, unmount } = renderHook(() => useSearchResults({}));

    act(() => {
      window.history.replaceState(
        null,
        "",
        "/search?q=%20%20react%20%20&tab=usernames&page=1000",
      );
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/users/search?q=react&tab=usernames&page=1000",
        expect.any(Object),
      );
    });
    expect(result.current.searchTerm).toBe("  react  ");
    expect(result.current.activeTab).toBe("usernames");

    // Invalid tab and out-of-range / non-integer pages fall back to "top" and 1
    for (const badPage of ["0", "-1", "1001", "1.5", "abc"]) {
      act(() => {
        window.history.replaceState(
          null,
          "",
          `/search?q=design&tab=invalid&page=${badPage}`,
        );
        window.dispatchEvent(new PopStateEvent("popstate"));
      });

      await waitFor(() => {
        expect(fetchMock).toHaveBeenLastCalledWith(
          "/api/users/search?q=design&tab=top&page=1",
          expect.any(Object),
        );
      });
      expect(result.current.activeTab).toBe("top");
    }

    // Missing query resets back to idle state
    act(() => {
      window.history.replaceState(null, "", "/search");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    expect(result.current.searchTerm).toBe("");
    expect(result.current.canSearch).toBe(false);
    expect(result.current.searchResults).toBeNull();
    expect(result.current.isLoading).toBe(false);

    const callsBeforeUnmount = fetchMock.mock.calls.length;
    unmount();

    act(() => {
      window.history.replaceState(null, "", "/search?q=after-unmount");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(fetchMock).toHaveBeenCalledTimes(callsBeforeUnmount);
  });

  it("synchronizes state when initial props change on rerender", async () => {
    const { result, rerender } = renderHook(
      (props: {
        initialQuery?: string;
        initialTab?: SearchTab;
        initialPage?: number;
      }) => useSearchResults(props),
      {
        initialProps: {
          initialQuery: "alice",
          initialTab: "top" as SearchTab,
          initialPage: 1,
        },
      },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    rerender({
      initialQuery: "  bob  ",
      initialTab: "people",
      initialPage: 2,
    });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/users/search?q=bob&tab=people&page=2",
        expect.any(Object),
      );
    });
    expect(result.current.searchTerm).toBe("  bob  ");
    expect(result.current.activeTab).toBe("people");
  });

  it("handles server errors, non-JSON/invalid responses, Error rejections, and non-Error rejections", async () => {
    const cases: {
      mockImpl: () => Promise<Response>;
      expectedError: string;
    }[] = [
      {
        mockImpl: () =>
          Promise.resolve(
            createJsonResponse({ error: "Too many requests." }, 429),
          ),
        expectedError: "Too many requests.",
      },
      {
        mockImpl: () =>
          Promise.resolve(createJsonResponse({ error: 500 }, 500)),
        expectedError: "Unable to search. Please try again.",
      },
      {
        mockImpl: () =>
          Promise.resolve(new Response("<html>error</html>", { status: 500 })),
        expectedError: "Unable to search. Please try again.",
      },
      {
        mockImpl: () =>
          Promise.resolve(
            new Response("not-json", {
              status: 200,
              headers: { "content-type": "text/plain" },
            }),
          ),
        expectedError: "Received an invalid search response.",
      },
      {
        mockImpl: () => Promise.resolve(createJsonResponse({ results: [] })),
        expectedError: "Received an invalid search response.",
      },
      {
        mockImpl: () => Promise.reject(new Error("Network down")),
        expectedError: "Network down",
      },
      {
        mockImpl: () => Promise.reject("boom"),
        expectedError: "Something went wrong. Please try again.",
      },
    ];

    const { result } = renderHook(() => useSearchResults({}));

    act(() => {
      result.current.handleSearchChange("alice");
    });

    for (const testCase of cases) {
      fetchMock.mockImplementationOnce(testCase.mockImpl);

      act(() => {
        result.current.handleSearchSubmit();
      });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
      expect(result.current.searchResults).toBeNull();
      expect(result.current.error).toBe(testCase.expectedError);
    }
  });

  it("ignores AbortError and aborts in-flight requests on change and unmount", async () => {
    const firstPending = createDeferred<Response>();
    const signals: AbortSignal[] = [];

    fetchMock.mockImplementation(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        const signal = init?.signal as AbortSignal;
        signals.push(signal);

        if (signals.length === 1) {
          return firstPending.promise;
        }

        if (signals.length === 2) {
          return Promise.resolve(
            createJsonResponse(
              buildSearchResponse({ tab: "threads", total: 3 }),
            ),
          );
        }

        return createDeferred<Response>().promise;
      },
    );

    const { result, unmount } = renderHook(() =>
      useSearchResults({ initialQuery: "alice" }),
    );

    expect(signals[0].aborted).toBe(false);

    // Switching tab aborts the first request and keeps the fresh response
    act(() => {
      result.current.handleTabChange("threads");
    });
    expect(signals[0].aborted).toBe(true);

    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    await act(async () => {
      firstPending.reject(abortError);
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.error).toBe("");
    expect(result.current.searchResults?.tab).toBe("threads");
    expect(result.current.searchResults?.total).toBe(3);

    // Starting a third request and unmounting aborts its signal
    act(() => {
      result.current.handleTabChange("people");
    });
    expect(signals[2].aborted).toBe(false);

    unmount();
    expect(signals[2].aborted).toBe(true);
  });
});
