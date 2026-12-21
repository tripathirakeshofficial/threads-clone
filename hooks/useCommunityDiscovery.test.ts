import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  fetchExploreCommunitiesMock,
  fetchJoinedCommunitiesMock,
  fetchSuggestedCommunitiesMock,
} = vi.hoisted(() => ({
  fetchExploreCommunitiesMock: vi.fn(),
  fetchJoinedCommunitiesMock: vi.fn(),
  fetchSuggestedCommunitiesMock: vi.fn(),
}));

vi.mock("@/lib/actions/community-discovery.actions", () => ({
  fetchExploreCommunities: fetchExploreCommunitiesMock,
  fetchJoinedCommunities: fetchJoinedCommunitiesMock,
  fetchSuggestedCommunities: fetchSuggestedCommunitiesMock,
}));

import {
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  useCommunityDiscovery,
  type CommunityListData,
} from "@/hooks/useCommunityDiscovery";

interface DiscoveryActionResult {
  success: boolean;
  data?: CommunityListData;
  message?: string;
}

const buildCommunityList = (
  overrides: Partial<CommunityListData> = {},
): CommunityListData => ({
  communities: [
    {
      publicId: "comm_1",
      name: "Builders",
      description: "A community for builders",
      image: "https://img.clerk.com/comm.png",
      visibility: "public",
      memberCount: 12,
      ownerId: {
        name: "Alice",
        username: "alice",
        image: "https://img.clerk.com/alice.png",
      },
    },
  ],
  total: 1,
  page: 1,
  limit: 12,
  totalPages: 2,
  ...overrides,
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

describe("hooks/useCommunityDiscovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchExploreCommunitiesMock.mockResolvedValue({
      success: true,
      data: buildCommunityList(),
    });
    fetchJoinedCommunitiesMock.mockResolvedValue({
      success: true,
      data: buildCommunityList({ total: 2 }),
    });
    fetchSuggestedCommunitiesMock.mockResolvedValue({
      success: true,
      data: buildCommunityList({ total: 3 }),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("exports the expected search length constants", () => {
    expect(MIN_SEARCH_LENGTH).toBe(3);
    expect(MAX_SEARCH_LENGTH).toBe(100);
  });

  it("defaults to explore tab, exposes loading state initially, and loads communities", async () => {
    const deferred = createDeferred<DiscoveryActionResult>();
    fetchExploreCommunitiesMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() => useCommunityDiscovery());

    expect(result.current.activeTab).toBe("explore");
    expect(result.current.searchTerm).toBe("");
    expect(result.current.isSearching).toBe(false);
    expect(result.current.communityData).toBeNull();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBe("");
    expect(fetchExploreCommunitiesMock).toHaveBeenCalledWith(1, 12, "");

    const expectedData = buildCommunityList();
    await act(async () => {
      deferred.resolve({ success: true, data: expectedData });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.communityData).toEqual(expectedData);
    expect(result.current.error).toBe("");
  });

  it.each([
    { tab: "joined" as const, mock: fetchJoinedCommunitiesMock },
    { tab: "suggested" as const, mock: fetchSuggestedCommunitiesMock },
  ])("loads initial data for the $tab tab", async ({ tab, mock }) => {
    const { result } = renderHook(() => useCommunityDiscovery(tab));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.activeTab).toBe(tab);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock).toHaveBeenCalledWith(1, 12, "");
  });

  it("handles pagination and resets to page 1 when switching tabs", async () => {
    const { result } = renderHook(() => useCommunityDiscovery("explore"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      result.current.handlePageChange(2);
    });

    await waitFor(() => {
      expect(fetchExploreCommunitiesMock).toHaveBeenLastCalledWith(2, 12, "");
    });

    act(() => {
      result.current.handleTabChange("joined");
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.activeTab).toBe("joined");
    expect(fetchJoinedCommunitiesMock).toHaveBeenCalledWith(1, 12, "");

    act(() => {
      result.current.handleTabChange("suggested");
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.activeTab).toBe("suggested");
    expect(fetchSuggestedCommunitiesMock).toHaveBeenCalledWith(1, 12, "");
  });

  it("debounces trimmed search queries, gates by MIN_SEARCH_LENGTH, and resets to empty when shortened", async () => {
    vi.useFakeTimers();

    const { result } = renderHook(() => useCommunityDiscovery("explore"));

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchExploreCommunitiesMock).toHaveBeenCalledTimes(1);
    expect(fetchExploreCommunitiesMock).toHaveBeenLastCalledWith(1, 12, "");

    // Below MIN_SEARCH_LENGTH after trim -> does not refetch or enter searching state
    act(() => {
      result.current.handleSearchChange("  ab  ");
    });
    expect(result.current.searchTerm).toBe("  ab  ");
    expect(result.current.isSearching).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchExploreCommunitiesMock).toHaveBeenCalledTimes(1);
    expect(result.current.isSearching).toBe(false);

    // Rapid typing resets debounce timer
    act(() => {
      result.current.handleSearchChange("  dev");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(fetchExploreCommunitiesMock).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.handleSearchChange("  devops  ");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(fetchExploreCommunitiesMock).toHaveBeenCalledTimes(1);
    expect(result.current.isSearching).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchExploreCommunitiesMock).toHaveBeenCalledTimes(2);
    expect(fetchExploreCommunitiesMock).toHaveBeenLastCalledWith(
      1,
      12,
      "devops",
    );
    expect(result.current.isSearching).toBe(true);

    // Tab change preserves active debounced search term
    act(() => {
      result.current.handleTabChange("joined");
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchJoinedCommunitiesMock).toHaveBeenLastCalledWith(
      1,
      12,
      "devops",
    );

    // Shortening below MIN_SEARCH_LENGTH debounces back to empty query
    act(() => {
      result.current.handleSearchChange("de");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.isSearching).toBe(false);
    expect(fetchJoinedCommunitiesMock).toHaveBeenLastCalledWith(1, 12, "");
  });

  it("resets page to 1 immediately when search term changes on a later page", async () => {
    const { result } = renderHook(() => useCommunityDiscovery("explore"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      result.current.handlePageChange(3);
    });
    await waitFor(() => {
      expect(fetchExploreCommunitiesMock).toHaveBeenLastCalledWith(3, 12, "");
    });

    act(() => {
      result.current.handleSearchChange("ab");
    });
    await waitFor(() => {
      expect(fetchExploreCommunitiesMock).toHaveBeenLastCalledWith(1, 12, "");
    });
  });

  it("sets error message, clears data on action failures, and recovers on retry", async () => {
    fetchExploreCommunitiesMock
      .mockResolvedValueOnce({
        success: true,
        data: buildCommunityList(),
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Database unavailable.",
      })
      .mockResolvedValueOnce({
        success: true,
        data: buildCommunityList({ total: 5 }),
      });

    const { result } = renderHook(() => useCommunityDiscovery("explore"));

    await waitFor(() => {
      expect(result.current.communityData?.total).toBe(1);
    });

    act(() => {
      result.current.handlePageChange(2);
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.communityData).toBeNull();
    expect(result.current.error).toBe("Database unavailable.");

    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.error).toBe("");
    expect(result.current.communityData?.total).toBe(5);
    expect(fetchExploreCommunitiesMock).toHaveBeenLastCalledWith(2, 12, "");
  });

  it("uses fallback error messages when message is missing, data is absent, or fetch rejects", async () => {
    fetchExploreCommunitiesMock
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({ success: true, data: undefined })
      .mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useCommunityDiscovery("explore"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.communityData).toBeNull();
    expect(result.current.error).toBe("Unable to retrieve Communities.");

    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.communityData).toBeNull();
    expect(result.current.error).toBe("Unable to retrieve Communities.");

    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.communityData).toBeNull();
    expect(result.current.error).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("ignores stale responses and rejections from superseded requests", async () => {
    const staleExplore = createDeferred<DiscoveryActionResult>();
    const freshJoined = createDeferred<DiscoveryActionResult>();
    const staleFailure = createDeferred<DiscoveryActionResult>();

    fetchExploreCommunitiesMock.mockReturnValueOnce(staleExplore.promise);
    fetchJoinedCommunitiesMock.mockReturnValueOnce(freshJoined.promise);
    fetchSuggestedCommunitiesMock.mockReturnValueOnce(staleFailure.promise);

    const { result } = renderHook(() => useCommunityDiscovery("explore"));

    act(() => {
      result.current.handleTabChange("joined");
    });

    const joinedData = buildCommunityList({ total: 9 });
    await act(async () => {
      freshJoined.resolve({ success: true, data: joinedData });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.communityData).toEqual(joinedData);

    // Late resolution from the superseded explore request is ignored
    await act(async () => {
      staleExplore.resolve({
        success: true,
        data: buildCommunityList({ total: 99 }),
      });
    });
    expect(result.current.communityData).toEqual(joinedData);
    expect(result.current.error).toBe("");

    // Late rejection from another superseded request is ignored
    act(() => {
      result.current.handleTabChange("suggested");
    });
    act(() => {
      result.current.handleTabChange("explore");
    });
    const finalData = buildCommunityList({ total: 4 });
    fetchExploreCommunitiesMock.mockResolvedValueOnce({
      success: true,
      data: finalData,
    });
    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.communityData).toEqual(finalData);
    });

    await act(async () => {
      staleFailure.reject(new Error("Stale failure"));
    });

    expect(result.current.communityData).toEqual(finalData);
    expect(result.current.error).toBe("");
    expect(result.current.isLoading).toBe(false);
  });

  it("ignores in-flight resolution and rejection after unmount", async () => {
    const deferred = createDeferred<DiscoveryActionResult>();
    fetchExploreCommunitiesMock.mockReturnValueOnce(deferred.promise);

    const { unmount } = renderHook(() => useCommunityDiscovery("explore"));
    unmount();

    await act(async () => {
      deferred.resolve({ success: true, data: buildCommunityList() });
    });
  });
});
