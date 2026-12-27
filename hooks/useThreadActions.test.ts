import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  refreshMock,
  usePathnameMock,
  bookmarkThreadMock,
  unbookmarkThreadMock,
  likeThreadMock,
  unlikeThreadMock,
  repostThreadMock,
  unrepostThreadMock,
  deleteThreadMock,
  toastErrorMock,
  toastSuccessMock,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  usePathnameMock: vi.fn(),
  bookmarkThreadMock: vi.fn(),
  unbookmarkThreadMock: vi.fn(),
  likeThreadMock: vi.fn(),
  unlikeThreadMock: vi.fn(),
  repostThreadMock: vi.fn(),
  unrepostThreadMock: vi.fn(),
  deleteThreadMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    refresh: refreshMock,
  }),
  usePathname: usePathnameMock,
}));

vi.mock("@/lib/actions/bookmark.actions", () => ({
  bookmarkThread: bookmarkThreadMock,
  unbookmarkThread: unbookmarkThreadMock,
}));

vi.mock("@/lib/actions/like.actions", () => ({
  likeThread: likeThreadMock,
  unlikeThread: unlikeThreadMock,
}));

vi.mock("@/lib/actions/repost.actions", () => ({
  repostThread: repostThreadMock,
  unrepostThread: unrepostThreadMock,
}));

vi.mock("@/lib/actions/thread.actions", () => ({
  deleteThread: deleteThreadMock,
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastErrorMock,
    success: toastSuccessMock,
  },
}));

import { useThreadActions } from "@/hooks/useThreadActions";

describe("hooks/useThreadActions", () => {
  const baseParams = {
    id: "507f1f77bcf86cd799439011",
    isReply: false,
    isGuest: false,
    threadUrl: "/alice/thread/pub_1",
    initialLikeCount: 2,
    initialIsLiked: false,
    initialRepostCount: 1,
    initialIsReposted: false,
    initialIsBookmarked: false,
    canRepostOrQuote: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    usePathnameMock.mockReturnValue("/");
  });

  it("toggles bookmark optimistically, shows toast, and refreshes on success", async () => {
    bookmarkThreadMock.mockResolvedValueOnce({
      success: true,
      message: "Thread saved.",
    });
    unbookmarkThreadMock.mockResolvedValueOnce({
      success: false,
    });

    const { result } = renderHook(() => useThreadActions(baseParams));

    act(() => {
      result.current.handleBookmark();
    });

    expect(result.current.isBookmarked).toBe(true);
    expect(result.current.isBookmarkPending).toBe(true);

    await waitFor(() => {
      expect(result.current.isBookmarkPending).toBe(false);
    });

    expect(bookmarkThreadMock).toHaveBeenCalledWith(baseParams.id);
    expect(toastSuccessMock).toHaveBeenCalledWith("Saved to bookmarks.");
    expect(refreshMock).toHaveBeenCalled();

    // Unbookmark failure with fallback error message
    act(() => {
      result.current.handleBookmark();
    });
    await waitFor(() => {
      expect(result.current.isBookmarkPending).toBe(false);
    });
    expect(result.current.isBookmarked).toBe(true);
    expect(result.current.errorMessage).toBe(
      "Unable to update saved status. Please try again.",
    );
  });

  it("rolls back bookmark state and sets errorMessage on failure", async () => {
    bookmarkThreadMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to save this thread.",
    });

    const { result } = renderHook(() => useThreadActions(baseParams));

    act(() => {
      result.current.handleBookmark();
    });

    await waitFor(() => {
      expect(result.current.isBookmarkPending).toBe(false);
    });

    expect(result.current.isBookmarked).toBe(false);
    expect(result.current.errorMessage).toBe("Unable to save this thread.");
  });

  it("rolls back unbookmark on thrown error and uses fallback message", async () => {
    unbookmarkThreadMock.mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() =>
      useThreadActions({ ...baseParams, initialIsBookmarked: true }),
    );

    act(() => {
      result.current.handleBookmark();
    });

    await waitFor(() => {
      expect(result.current.isBookmarkPending).toBe(false);
    });

    expect(result.current.isBookmarked).toBe(true);
    expect(result.current.errorMessage).toBe(
      "Unable to update saved status. Please try again.",
    );
  });

  it("likes and unlikes optimistically, and rolls back on failure/throw", async () => {
    likeThreadMock.mockResolvedValueOnce({ success: true });
    unlikeThreadMock.mockResolvedValueOnce({
      success: false,
      message: "Unlike failed",
    });
    likeThreadMock.mockRejectedValueOnce(new Error("boom"));

    const { result } = renderHook(() => useThreadActions(baseParams));

    act(() => {
      result.current.handleLike();
    });
    await waitFor(() => expect(result.current.isLikePending).toBe(false));
    expect(result.current.isLiked).toBe(true);
    expect(result.current.likeCount).toBe(3);

    act(() => {
      result.current.handleLike();
    });
    await waitFor(() => expect(result.current.isLikePending).toBe(false));
    expect(result.current.isLiked).toBe(true);
    expect(result.current.likeCount).toBe(3);
    expect(result.current.errorMessage).toBe("Unlike failed");

    const { result: fresh } = renderHook(() =>
      useThreadActions({ ...baseParams, initialLikeCount: 0 }),
    );
    act(() => {
      fresh.current.handleLike();
    });
    await waitFor(() => expect(fresh.current.isLikePending).toBe(false));
    expect(fresh.current.isLiked).toBe(false);
    expect(fresh.current.likeCount).toBe(0);
    expect(fresh.current.errorMessage).toBe(
      "Unable to update the like. Please try again.",
    );
  });

  it("reposts, unreposts, respects canRepostOrQuote guard, and rolls back on failure/throw", async () => {
    const { result: blocked } = renderHook(() =>
      useThreadActions({ ...baseParams, canRepostOrQuote: false }),
    );
    act(() => {
      blocked.current.handleRepost();
    });
    expect(repostThreadMock).not.toHaveBeenCalled();

    // Repost failure with custom and fallback messages
    repostThreadMock
      .mockResolvedValueOnce({ success: false, message: "Repost blocked" })
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({ success: true });
    unrepostThreadMock
      .mockResolvedValueOnce({ success: true })
      .mockRejectedValueOnce(new Error("net"));

    const { result } = renderHook(() => useThreadActions(baseParams));

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => expect(result.current.isRepostPending).toBe(false));
    expect(result.current.errorMessage).toBe("Repost blocked");

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => expect(result.current.isRepostPending).toBe(false));
    expect(result.current.errorMessage).toBe(
      "Unable to update repost. Please try again.",
    );

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => expect(result.current.isRepostPending).toBe(false));
    expect(result.current.isReposted).toBe(true);
    expect(result.current.repostCount).toBe(2);
    expect(toastSuccessMock).toHaveBeenCalledWith("Reposted.");

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => expect(result.current.isRepostPending).toBe(false));
    expect(result.current.isReposted).toBe(false);
    expect(result.current.repostCount).toBe(1);
    expect(toastSuccessMock).toHaveBeenCalledWith("Repost removed.");

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => expect(result.current.isRepostPending).toBe(false));
    expect(result.current.isReposted).toBe(false);
    expect(result.current.repostCount).toBe(1);
    expect(result.current.errorMessage).toBe(
      "Unable to update repost. Please try again.",
    );
  });

  it("blocks guest users and ignores concurrent bookmark toggles", async () => {
    const { result: guestResult } = renderHook(() =>
      useThreadActions({ ...baseParams, isGuest: true }),
    );

    act(() => {
      guestResult.current.handleLike();
      guestResult.current.handleRepost();
      guestResult.current.handleBookmark();
    });

    expect(likeThreadMock).not.toHaveBeenCalled();
    expect(repostThreadMock).not.toHaveBeenCalled();
    expect(bookmarkThreadMock).not.toHaveBeenCalled();

    let resolveBookmark!: (value: {
      success: boolean;
      message: string;
    }) => void;
    bookmarkThreadMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveBookmark = resolve;
        }),
    );

    const { result } = renderHook(() => useThreadActions(baseParams));

    act(() => {
      result.current.handleBookmark();
    });
    expect(result.current.isBookmarkPending).toBe(true);

    act(() => {
      result.current.handleBookmark();
    });
    expect(bookmarkThreadMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveBookmark({ success: true, message: "Thread saved." });
    });

    await waitFor(() => {
      expect(result.current.isBookmarkPending).toBe(false);
    });
    expect(result.current.isBookmarked).toBe(true);
  });

  it("syncs initial props when they update", () => {
    const { result, rerender } = renderHook(
      (props: typeof baseParams) => useThreadActions(props),
      { initialProps: baseParams },
    );

    rerender({
      ...baseParams,
      initialLikeCount: 10,
      initialIsLiked: true,
      initialRepostCount: 4,
      initialIsReposted: true,
      initialIsBookmarked: true,
    });

    expect(result.current.likeCount).toBe(10);
    expect(result.current.isLiked).toBe(true);
    expect(result.current.repostCount).toBe(4);
    expect(result.current.isReposted).toBe(true);
    expect(result.current.isBookmarked).toBe(true);
  });

  it("deletes reply and redirects to / when on /thread/[id] or threadUrl", async () => {
    usePathnameMock.mockReturnValue(`/thread/${baseParams.id}`);
    deleteThreadMock.mockResolvedValueOnce({ success: true });
    const onSuccess = vi.fn();

    const { result } = renderHook(() =>
      useThreadActions({ ...baseParams, isReply: true }),
    );

    await act(async () => {
      result.current.handleDelete(onSuccess);
    });

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(deleteThreadMock).toHaveBeenCalledWith(baseParams.id);
    expect(toastSuccessMock).toHaveBeenCalledWith(
      "Reply deleted successfully.",
    );
    expect(pushMock).toHaveBeenCalledWith("/");

    usePathnameMock.mockReturnValue(baseParams.threadUrl);
    deleteThreadMock.mockResolvedValueOnce({ success: true });
    await act(async () => {
      result.current.handleDelete(vi.fn());
    });
    expect(pushMock).toHaveBeenCalledTimes(2);
  });

  it("refreshes instead of redirecting when deleting off /thread/[id]", async () => {
    usePathnameMock.mockReturnValue("/saved");
    deleteThreadMock.mockResolvedValueOnce({ success: true });
    const onSuccess = vi.fn();

    const { result } = renderHook(() => useThreadActions(baseParams));

    await act(async () => {
      result.current.handleDelete(onSuccess);
    });

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(refreshMock).toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("sets errorMessage and shows toast on delete failure and thrown errors", async () => {
    deleteThreadMock
      .mockResolvedValueOnce({
        success: false,
        message: "Forbidden",
      })
      .mockResolvedValueOnce({
        success: false,
      });

    const { result: replyHook } = renderHook(() =>
      useThreadActions({ ...baseParams, isReply: true }),
    );

    await act(async () => {
      replyHook.current.handleDelete(vi.fn());
    });

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith("Unable to delete reply."),
    );
    expect(replyHook.current.errorMessage).toBe("Forbidden");

    await act(async () => {
      replyHook.current.handleDelete(vi.fn());
    });
    expect(replyHook.current.errorMessage).toBe(
      "Unable to delete reply. Please try again.",
    );

    deleteThreadMock.mockRejectedValueOnce(new Error("crash"));

    const { result: threadHook } = renderHook(() =>
      useThreadActions(baseParams),
    );

    await act(async () => {
      threadHook.current.handleDelete(vi.fn());
    });

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith("Unable to delete thread."),
    );
  });
});
