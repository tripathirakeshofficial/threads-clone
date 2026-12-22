import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  fetchCommunityMemberDirectoryMock,
  updateCommunityMemberRoleMock,
  toastSuccessMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  fetchCommunityMemberDirectoryMock: vi.fn(),
  updateCommunityMemberRoleMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("@/lib/actions/community-member-directory.actions", () => ({
  fetchCommunityMemberDirectory: fetchCommunityMemberDirectoryMock,
  updateCommunityMemberRole: updateCommunityMemberRoleMock,
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

import {
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  useCommunityMemberDirectory,
  type CommunityDirectoryData,
} from "@/hooks/useCommunityMemberDirectory";

interface MemberDirectoryActionResult {
  success: boolean;
  data?: CommunityDirectoryData;
  message?: string;
}

const buildDirectoryData = (
  overrides: Partial<CommunityDirectoryData> = {},
): CommunityDirectoryData => ({
  members: [
    {
      userId: "user_1",
      name: "Alice Johnson",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
      bio: "Community builder",
      role: "owner",
      joinedAt: "2026-12-01T10:00:00.000Z",
    },
    {
      userId: "user_2",
      name: "Bob Smith",
      username: "bob",
      image: "",
      bio: "",
      role: "member",
      joinedAt: null,
    },
  ],
  total: 2,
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

describe("hooks/useCommunityMemberDirectory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchCommunityMemberDirectoryMock.mockResolvedValue({
      success: true,
      data: buildDirectoryData(),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("exports the expected search length constants", () => {
    expect(MIN_SEARCH_LENGTH).toBe(3);
    expect(MAX_SEARCH_LENGTH).toBe(100);
  });

  it("exposes initial loading state and loads members for the given community", async () => {
    const deferred = createDeferred<MemberDirectoryActionResult>();
    fetchCommunityMemberDirectoryMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() => useCommunityMemberDirectory("comm_1"));

    expect(result.current.searchTerm).toBe("");
    expect(result.current.isSearching).toBe(false);
    expect(result.current.directoryData).toBeNull();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBe("");
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenCalledWith(
      "comm_1",
      1,
      12,
      "",
    );

    const expectedData = buildDirectoryData();
    await act(async () => {
      deferred.resolve({ success: true, data: expectedData });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.directoryData).toEqual(expectedData);
    expect(result.current.error).toBe("");
  });

  it("handles pagination and refetches when publicId changes", async () => {
    const { result, rerender } = renderHook(
      ({ publicId }) => useCommunityMemberDirectory(publicId),
      { initialProps: { publicId: "comm_1" } },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      result.current.handlePageChange(2);
    });

    await waitFor(() => {
      expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
        "comm_1",
        2,
        12,
        "",
      );
    });

    rerender({ publicId: "comm_2" });

    await waitFor(() => {
      expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
        "comm_2",
        2,
        12,
        "",
      );
    });
  });

  it("debounces trimmed search queries, gates by MIN_SEARCH_LENGTH, and resets when shortened", async () => {
    vi.useFakeTimers();

    const { result, rerender } = renderHook(
      ({ publicId }) => useCommunityMemberDirectory(publicId),
      { initialProps: { publicId: "comm_1" } },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenCalledTimes(1);
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
      "comm_1",
      1,
      12,
      "",
    );

    act(() => {
      result.current.handleSearchChange("  ab  ");
    });
    expect(result.current.searchTerm).toBe("  ab  ");
    expect(result.current.isSearching).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenCalledTimes(1);
    expect(result.current.isSearching).toBe(false);

    act(() => {
      result.current.handleSearchChange("  ali");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.handleSearchChange("  alice  ");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenCalledTimes(1);
    expect(result.current.isSearching).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenCalledTimes(2);
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
      "comm_1",
      1,
      12,
      "alice",
    );
    expect(result.current.isSearching).toBe(true);

    act(() => {
      result.current.handlePageChange(2);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
      "comm_1",
      2,
      12,
      "alice",
    );

    rerender({ publicId: "comm_2" });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
      "comm_2",
      2,
      12,
      "alice",
    );

    act(() => {
      result.current.handleSearchChange("al");
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
      "comm_2",
      1,
      12,
      "alice",
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(result.current.isSearching).toBe(false);
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
      "comm_2",
      1,
      12,
      "",
    );
  });

  it("resets page to 1 immediately when search term changes on a later page", async () => {
    const { result } = renderHook(() => useCommunityMemberDirectory("comm_1"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      result.current.handlePageChange(3);
    });
    await waitFor(() => {
      expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
        "comm_1",
        3,
        12,
        "",
      );
    });

    act(() => {
      result.current.handleSearchChange("ab");
    });
    await waitFor(() => {
      expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
        "comm_1",
        1,
        12,
        "",
      );
    });
  });

  it("sets error message, clears data on failure, and recovers on retry", async () => {
    fetchCommunityMemberDirectoryMock
      .mockResolvedValueOnce({
        success: true,
        data: buildDirectoryData(),
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Directory unavailable.",
      })
      .mockResolvedValueOnce({
        success: true,
        data: buildDirectoryData({ total: 5 }),
      });

    const { result } = renderHook(() => useCommunityMemberDirectory("comm_1"));

    await waitFor(() => {
      expect(result.current.directoryData?.total).toBe(2);
    });

    act(() => {
      result.current.handlePageChange(2);
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.directoryData).toBeNull();
    expect(result.current.error).toBe("Directory unavailable.");

    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.error).toBe("");
    expect(result.current.directoryData?.total).toBe(5);
    expect(fetchCommunityMemberDirectoryMock).toHaveBeenLastCalledWith(
      "comm_1",
      2,
      12,
      "",
    );
  });

  it("uses fallback error messages when message is missing, data is absent, or fetch rejects", async () => {
    fetchCommunityMemberDirectoryMock
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({ success: true, data: undefined })
      .mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useCommunityMemberDirectory("comm_1"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.directoryData).toBeNull();
    expect(result.current.error).toBe("Unable to retrieve Community members.");

    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.directoryData).toBeNull();
    expect(result.current.error).toBe("Unable to retrieve Community members.");

    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.directoryData).toBeNull();
    expect(result.current.error).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("ignores stale responses and rejections from superseded requests", async () => {
    const staleFirst = createDeferred<MemberDirectoryActionResult>();
    const freshSecond = createDeferred<MemberDirectoryActionResult>();
    const staleFailure = createDeferred<MemberDirectoryActionResult>();
    const finalData = buildDirectoryData({ total: 4 });

    fetchCommunityMemberDirectoryMock
      .mockReturnValueOnce(staleFirst.promise)
      .mockReturnValueOnce(freshSecond.promise)
      .mockReturnValueOnce(staleFailure.promise)
      .mockResolvedValueOnce({ success: true, data: finalData });

    const { result, rerender } = renderHook(
      ({ publicId }) => useCommunityMemberDirectory(publicId),
      { initialProps: { publicId: "comm_1" } },
    );

    rerender({ publicId: "comm_2" });

    const freshData = buildDirectoryData({ total: 9 });
    await act(async () => {
      freshSecond.resolve({ success: true, data: freshData });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.directoryData).toEqual(freshData);

    await act(async () => {
      staleFirst.resolve({
        success: true,
        data: buildDirectoryData({ total: 99 }),
      });
    });
    expect(result.current.directoryData).toEqual(freshData);
    expect(result.current.error).toBe("");

    rerender({ publicId: "comm_3" });
    act(() => {
      result.current.handleRetry();
    });

    await waitFor(() => {
      expect(result.current.directoryData).toEqual(finalData);
    });

    await act(async () => {
      staleFailure.reject(new Error("Stale failure"));
    });

    expect(result.current.directoryData).toEqual(finalData);
    expect(result.current.error).toBe("");
    expect(result.current.isLoading).toBe(false);
  });

  it("ignores in-flight resolution and rejection after unmount", async () => {
    const first = createDeferred<MemberDirectoryActionResult>();
    const second = createDeferred<MemberDirectoryActionResult>();

    fetchCommunityMemberDirectoryMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const firstRender = renderHook(() => useCommunityMemberDirectory("comm_1"));
    firstRender.unmount();

    await act(async () => {
      first.resolve({ success: true, data: buildDirectoryData() });
    });

    const secondRender = renderHook(() =>
      useCommunityMemberDirectory("comm_2"),
    );
    secondRender.unmount();

    await act(async () => {
      second.reject(new Error("Unmounted failure"));
    });
  });

  it("updates member role in state on success and shows toasts on failure or rejection", async () => {
    updateCommunityMemberRoleMock
      .mockResolvedValueOnce({ success: true, message: "Updated" })
      .mockResolvedValueOnce({ success: false, message: "Not allowed." })
      .mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useCommunityMemberDirectory("comm_1"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.handleRoleChange("user_2", "moderator");
    });

    expect(updateCommunityMemberRoleMock).toHaveBeenCalledWith(
      "comm_1",
      "user_2",
      "moderator",
    );
    expect(result.current.directoryData?.members[1].role).toBe("moderator");
    expect(toastSuccessMock).toHaveBeenCalledWith("Member role updated.");
    expect(result.current.updatingUserId).toBeNull();

    await act(async () => {
      await result.current.handleRoleChange("user_2", "admin");
    });

    expect(toastErrorMock).toHaveBeenCalledWith("Not allowed.");
    expect(result.current.directoryData?.members[1].role).toBe("moderator");

    await act(async () => {
      await result.current.handleRoleChange("user_2", "member");
    });

    expect(toastErrorMock).toHaveBeenCalledWith(
      "Unable to update member role. Please try again.",
    );
    expect(result.current.updatingUserId).toBeNull();
  });
});
