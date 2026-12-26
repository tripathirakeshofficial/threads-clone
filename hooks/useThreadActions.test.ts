import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  refreshMock,
  usePathnameMock,
  likeThreadMock,
  unlikeThreadMock,
  repostThreadMock,
  unrepostThreadMock,
  deleteThreadMock,
  toastSuccessMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  usePathnameMock: vi.fn(),
  likeThreadMock: vi.fn(),
  unlikeThreadMock: vi.fn(),
  repostThreadMock: vi.fn(),
  unrepostThreadMock: vi.fn(),
  deleteThreadMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
  usePathname: usePathnameMock,
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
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

import { useThreadActions } from "@/hooks/useThreadActions";

interface ActionResult {
  success: boolean;
  message?: string;
}

const createDeferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
};

const defaultParams = {
  id: "th_123",
  isReply: false,
  isGuest: false,
  threadUrl: "/@alice/thread/th_123",
  initialLikeCount: 5,
  initialIsLiked: false,
  initialRepostCount: 2,
  initialIsReposted: false,
  canRepostOrQuote: true,
};

describe("hooks/useThreadActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePathnameMock.mockReturnValue("/");
    likeThreadMock.mockResolvedValue({ success: true });
    unlikeThreadMock.mockResolvedValue({ success: true });
    repostThreadMock.mockResolvedValue({ success: true });
    unrepostThreadMock.mockResolvedValue({ success: true });
    deleteThreadMock.mockResolvedValue({ success: true });
  });

  it("initializes state from params and exposes setErrorMessage", () => {
    const { result } = renderHook(() => useThreadActions(defaultParams));

    expect(result.current.errorMessage).toBe("");
    expect(result.current.likeCount).toBe(5);
    expect(result.current.isLiked).toBe(false);
    expect(result.current.repostCount).toBe(2);
    expect(result.current.isReposted).toBe(false);
    expect(result.current.isDeletePending).toBe(false);
    expect(result.current.isLikePending).toBe(false);
    expect(result.current.isRepostPending).toBe(false);

    act(() => {
      result.current.setErrorMessage("Manual error");
    });
    expect(result.current.errorMessage).toBe("Manual error");
  });

  it("syncs like and repost state when initial props change", () => {
    const { result, rerender } = renderHook(
      (props: typeof defaultParams) => useThreadActions(props),
      { initialProps: defaultParams },
    );

    rerender({
      ...defaultParams,
      initialLikeCount: 12,
      initialIsLiked: true,
      initialRepostCount: 7,
      initialIsReposted: true,
    });

    expect(result.current.likeCount).toBe(12);
    expect(result.current.isLiked).toBe(true);
    expect(result.current.repostCount).toBe(7);
    expect(result.current.isReposted).toBe(true);
  });

  it("ignores handleLike for guests without clearing existing error state", () => {
    const { result } = renderHook(() =>
      useThreadActions({ ...defaultParams, isGuest: true }),
    );

    act(() => {
      result.current.setErrorMessage("Sign in required");
    });

    act(() => {
      result.current.handleLike();
    });

    expect(result.current.isLiked).toBe(false);
    expect(result.current.likeCount).toBe(5);
    expect(result.current.errorMessage).toBe("Sign in required");
    expect(likeThreadMock).not.toHaveBeenCalled();
    expect(unlikeThreadMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("optimistically likes a thread, guards duplicate clicks, and refreshes on success", async () => {
    const deferred = createDeferred<ActionResult>();
    likeThreadMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() => useThreadActions(defaultParams));

    act(() => {
      result.current.setErrorMessage("Previous error");
    });

    act(() => {
      result.current.handleLike();
    });

    expect(result.current.errorMessage).toBe("");
    expect(result.current.isLiked).toBe(true);
    expect(result.current.likeCount).toBe(6);
    expect(result.current.isLikePending).toBe(true);
    expect(likeThreadMock).toHaveBeenCalledTimes(1);
    expect(likeThreadMock).toHaveBeenCalledWith("th_123");

    // Duplicate call while pending is ignored
    act(() => {
      result.current.handleLike();
    });
    expect(likeThreadMock).toHaveBeenCalledTimes(1);
    expect(unlikeThreadMock).not.toHaveBeenCalled();

    await act(async () => {
      deferred.resolve({ success: true });
    });

    await waitFor(() => {
      expect(result.current.isLikePending).toBe(false);
    });
    expect(result.current.isLiked).toBe(true);
    expect(result.current.likeCount).toBe(6);
    expect(result.current.errorMessage).toBe("");
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("optimistically unlikes a thread, clamps count at 0, and refreshes on success", async () => {
    const { result } = renderHook(() =>
      useThreadActions({
        ...defaultParams,
        initialLikeCount: 0,
        initialIsLiked: true,
      }),
    );

    act(() => {
      result.current.handleLike();
    });

    expect(result.current.isLiked).toBe(false);
    expect(result.current.likeCount).toBe(0);
    expect(unlikeThreadMock).toHaveBeenCalledTimes(1);
    expect(unlikeThreadMock).toHaveBeenCalledWith("th_123");

    await waitFor(() => {
      expect(result.current.isLikePending).toBe(false);
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("rolls back optimistic like state and sets message on action failure or fallback", async () => {
    likeThreadMock
      .mockResolvedValueOnce({ success: false, message: "Like blocked." })
      .mockResolvedValueOnce({ success: false });

    const { result } = renderHook(() => useThreadActions(defaultParams));

    act(() => {
      result.current.handleLike();
    });

    await waitFor(() => {
      expect(result.current.isLikePending).toBe(false);
    });
    expect(result.current.isLiked).toBe(false);
    expect(result.current.likeCount).toBe(5);
    expect(result.current.errorMessage).toBe("Like blocked.");
    expect(refreshMock).not.toHaveBeenCalled();

    act(() => {
      result.current.handleLike();
    });

    await waitFor(() => {
      expect(result.current.isLikePending).toBe(false);
    });
    expect(result.current.isLiked).toBe(false);
    expect(result.current.likeCount).toBe(5);
    expect(result.current.errorMessage).toBe(
      "Unable to update the like. Please try again.",
    );
  });

  it("rolls back optimistic unlike state and sets fallback error on rejection", async () => {
    unlikeThreadMock.mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() =>
      useThreadActions({
        ...defaultParams,
        initialLikeCount: 4,
        initialIsLiked: true,
      }),
    );

    act(() => {
      result.current.handleLike();
    });

    expect(result.current.isLiked).toBe(false);
    expect(result.current.likeCount).toBe(3);

    await waitFor(() => {
      expect(result.current.isLikePending).toBe(false);
    });
    expect(result.current.isLiked).toBe(true);
    expect(result.current.likeCount).toBe(4);
    expect(result.current.errorMessage).toBe(
      "Unable to update the like. Please try again.",
    );
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("ignores handleRepost for guests or when reposting is disallowed and not yet reposted", () => {
    const { result: guestResult } = renderHook(() =>
      useThreadActions({ ...defaultParams, isGuest: true }),
    );
    act(() => {
      guestResult.current.handleRepost();
    });

    const { result: disallowedResult } = renderHook(() =>
      useThreadActions({
        ...defaultParams,
        canRepostOrQuote: false,
        initialIsReposted: false,
      }),
    );
    act(() => {
      disallowedResult.current.handleRepost();
    });

    expect(repostThreadMock).not.toHaveBeenCalled();
    expect(unrepostThreadMock).not.toHaveBeenCalled();
  });

  it("optimistically reposts a thread, guards duplicate calls, and refreshes on success", async () => {
    const deferred = createDeferred<ActionResult>();
    repostThreadMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() => useThreadActions(defaultParams));

    act(() => {
      result.current.handleRepost();
    });

    expect(result.current.isReposted).toBe(true);
    expect(result.current.repostCount).toBe(3);
    expect(result.current.isRepostPending).toBe(true);
    expect(repostThreadMock).toHaveBeenCalledTimes(1);
    expect(repostThreadMock).toHaveBeenCalledWith("th_123");

    // Duplicate call while pending is ignored
    act(() => {
      result.current.handleRepost();
    });
    expect(repostThreadMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      deferred.resolve({ success: true });
    });

    await waitFor(() => {
      expect(result.current.isRepostPending).toBe(false);
    });
    expect(result.current.isReposted).toBe(true);
    expect(result.current.repostCount).toBe(3);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("allows unreposting even when canRepostOrQuote is false, clamps count at 0, and refreshes", async () => {
    const { result } = renderHook(() =>
      useThreadActions({
        ...defaultParams,
        canRepostOrQuote: false,
        initialRepostCount: 0,
        initialIsReposted: true,
      }),
    );

    act(() => {
      result.current.handleRepost();
    });

    expect(result.current.isReposted).toBe(false);
    expect(result.current.repostCount).toBe(0);
    expect(unrepostThreadMock).toHaveBeenCalledTimes(1);
    expect(unrepostThreadMock).toHaveBeenCalledWith("th_123");

    await waitFor(() => {
      expect(result.current.isRepostPending).toBe(false);
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("rolls back optimistic repost state on failure and rejection", async () => {
    repostThreadMock
      .mockResolvedValueOnce({ success: false, message: "Repost blocked." })
      .mockResolvedValueOnce({ success: false })
      .mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useThreadActions(defaultParams));

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => {
      expect(result.current.isRepostPending).toBe(false);
    });
    expect(result.current.isReposted).toBe(false);
    expect(result.current.repostCount).toBe(2);
    expect(result.current.errorMessage).toBe("Repost blocked.");

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => {
      expect(result.current.isRepostPending).toBe(false);
    });
    expect(result.current.errorMessage).toBe(
      "Unable to update repost. Please try again.",
    );

    act(() => {
      result.current.handleRepost();
    });
    await waitFor(() => {
      expect(result.current.isRepostPending).toBe(false);
    });
    expect(result.current.isReposted).toBe(false);
    expect(result.current.repostCount).toBe(2);
    expect(result.current.errorMessage).toBe(
      "Unable to update repost. Please try again.",
    );
  });

  it("deletes a thread, guards duplicate calls, invokes onSuccess, and redirects to home from threadUrl", async () => {
    usePathnameMock.mockReturnValue("/@alice/thread/th_123");
    const deferred = createDeferred<ActionResult>();
    deleteThreadMock.mockReturnValueOnce(deferred.promise);
    const onSuccess = vi.fn();

    const { result } = renderHook(() => useThreadActions(defaultParams));

    act(() => {
      result.current.setErrorMessage("Old error");
    });

    act(() => {
      result.current.handleDelete(onSuccess);
    });

    expect(result.current.errorMessage).toBe("");
    expect(result.current.isDeletePending).toBe(true);
    expect(deleteThreadMock).toHaveBeenCalledTimes(1);
    expect(deleteThreadMock).toHaveBeenCalledWith("th_123");
    expect(onSuccess).not.toHaveBeenCalled();

    // Duplicate call while delete is pending is ignored
    act(() => {
      result.current.handleDelete(vi.fn());
    });
    expect(deleteThreadMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      deferred.resolve({ success: true });
    });

    await waitFor(() => {
      expect(result.current.isDeletePending).toBe(false);
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(toastSuccessMock).toHaveBeenCalledWith(
      "Thread deleted successfully.",
    );
    expect(pushMock).toHaveBeenCalledWith("/");
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("redirects to home after deleting when pathname matches /thread/:id", async () => {
    usePathnameMock.mockReturnValue("/thread/th_123");
    const onSuccess = vi.fn();

    const { result } = renderHook(() => useThreadActions(defaultParams));

    act(() => {
      result.current.handleDelete(onSuccess);
    });

    await waitFor(() => {
      expect(result.current.isDeletePending).toBe(false);
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith("/");
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("deletes a reply and refreshes the current page when not on the thread route", async () => {
    usePathnameMock.mockReturnValue("/@alice");
    const onSuccess = vi.fn();

    const { result } = renderHook(() =>
      useThreadActions({ ...defaultParams, isReply: true }),
    );

    act(() => {
      result.current.handleDelete(onSuccess);
    });

    await waitFor(() => {
      expect(result.current.isDeletePending).toBe(false);
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(toastSuccessMock).toHaveBeenCalledWith(
      "Reply deleted successfully.",
    );
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      isReply: false,
      resultValue: { success: false, message: "Forbidden." },
      expectedError: "Forbidden.",
      expectedToast: "Unable to delete thread.",
    },
    {
      isReply: false,
      resultValue: { success: false },
      expectedError: "Unable to delete thread. Please try again.",
      expectedToast: "Unable to delete thread.",
    },
    {
      isReply: true,
      resultValue: { success: false, message: "Cannot remove reply." },
      expectedError: "Cannot remove reply.",
      expectedToast: "Unable to delete reply.",
    },
    {
      isReply: true,
      resultValue: { success: false },
      expectedError: "Unable to delete reply. Please try again.",
      expectedToast: "Unable to delete reply.",
    },
  ])(
    "sets error state and shows error toast when delete fails (isReply=$isReply, message=$resultValue.message)",
    async ({ isReply, resultValue, expectedError, expectedToast }) => {
      deleteThreadMock.mockResolvedValueOnce(resultValue);
      const onSuccess = vi.fn();

      const { result } = renderHook(() =>
        useThreadActions({ ...defaultParams, isReply }),
      );

      act(() => {
        result.current.handleDelete(onSuccess);
      });

      await waitFor(() => {
        expect(result.current.isDeletePending).toBe(false);
      });
      expect(onSuccess).not.toHaveBeenCalled();
      expect(result.current.errorMessage).toBe(expectedError);
      expect(toastErrorMock).toHaveBeenCalledWith(expectedToast);
      expect(pushMock).not.toHaveBeenCalled();
      expect(refreshMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      isReply: false,
      expectedError: "Unable to delete thread. Please try again.",
      expectedToast: "Unable to delete thread.",
    },
    {
      isReply: true,
      expectedError: "Unable to delete reply. Please try again.",
      expectedToast: "Unable to delete reply.",
    },
  ])(
    "sets fallback error and shows error toast when delete rejects (isReply=$isReply)",
    async ({ isReply, expectedError, expectedToast }) => {
      deleteThreadMock.mockRejectedValueOnce(new Error("Network error"));
      const onSuccess = vi.fn();

      const { result } = renderHook(() =>
        useThreadActions({ ...defaultParams, isReply }),
      );

      act(() => {
        result.current.handleDelete(onSuccess);
      });

      await waitFor(() => {
        expect(result.current.isDeletePending).toBe(false);
      });
      expect(onSuccess).not.toHaveBeenCalled();
      expect(result.current.errorMessage).toBe(expectedError);
      expect(toastErrorMock).toHaveBeenCalledWith(expectedToast);
      expect(pushMock).not.toHaveBeenCalled();
      expect(refreshMock).not.toHaveBeenCalled();
    },
  );
});
