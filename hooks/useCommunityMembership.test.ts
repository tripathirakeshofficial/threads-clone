import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  fetchCommunityMembershipMock,
  joinCommunityMock,
  leaveCommunityMock,
  toastSuccessMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  fetchCommunityMembershipMock: vi.fn(),
  joinCommunityMock: vi.fn(),
  leaveCommunityMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

vi.mock("@/lib/actions/community-membership.actions", () => ({
  fetchCommunityMembership: fetchCommunityMembershipMock,
  joinCommunity: joinCommunityMock,
  leaveCommunity: leaveCommunityMock,
}));

import {
  useCommunityMembership,
  type MembershipStatus,
} from "@/hooks/useCommunityMembership";

interface MembershipActionResult {
  success: boolean;
  data?: {
    status: MembershipStatus;
    role: string | null;
  };
  message?: string;
}

interface JoinActionResult {
  success: boolean;
  data?: {
    status: MembershipStatus;
  };
  message?: string;
}

interface LeaveActionResult {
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

describe("hooks/useCommunityMembership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchCommunityMembershipMock.mockResolvedValue({
      success: true,
      data: { status: "none", role: null },
    });
  });

  it("exposes initial loading state and loads membership for the given community", async () => {
    const deferred = createDeferred<MembershipActionResult>();
    fetchCommunityMembershipMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

    expect(result.current.membershipStatus).toBe("none");
    expect(result.current.membershipRole).toBeNull();
    expect(result.current.memberCount).toBe(10);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isJoining).toBe(false);
    expect(result.current.isLeaving).toBe(false);
    expect(result.current.membershipError).toBe(false);
    expect(fetchCommunityMembershipMock).toHaveBeenCalledWith("comm_1");

    await act(async () => {
      deferred.resolve({
        success: true,
        data: { status: "active", role: "moderator" },
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.membershipStatus).toBe("active");
    expect(result.current.membershipRole).toBe("moderator");
    expect(result.current.membershipError).toBe(false);
  });

  it("syncs memberCount and refetches membership when publicId or initialMemberCount changes", async () => {
    const { result, rerender } = renderHook(
      ({ publicId, initialMemberCount }) =>
        useCommunityMembership(publicId, initialMemberCount),
      { initialProps: { publicId: "comm_1", initialMemberCount: 5 } },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.memberCount).toBe(5);

    rerender({ publicId: "comm_1", initialMemberCount: 8 });
    expect(result.current.memberCount).toBe(8);
    expect(fetchCommunityMembershipMock).toHaveBeenCalledTimes(1);

    rerender({ publicId: "comm_2", initialMemberCount: 14 });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.memberCount).toBe(14);
    expect(fetchCommunityMembershipMock).toHaveBeenNthCalledWith(2, "comm_2");
  });

  it("sets membershipError when fetch fails, data is missing, or rejects, and clears it on retry", async () => {
    fetchCommunityMembershipMock
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({ success: true, data: undefined })
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        success: true,
        data: { status: "active", role: "member" },
      });

    const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.membershipError).toBe(true);

    await act(async () => {
      await result.current.loadMembership();
    });
    expect(result.current.membershipError).toBe(true);
    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.loadMembership();
    });
    expect(result.current.membershipError).toBe(true);
    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.loadMembership();
    });
    expect(result.current.membershipError).toBe(false);
    expect(result.current.membershipStatus).toBe("active");
    expect(result.current.membershipRole).toBe("member");
    expect(result.current.isLoading).toBe(false);
  });

  it("ignores stale responses and rejections from superseded requests", async () => {
    const staleFirst = createDeferred<MembershipActionResult>();
    const freshSecond = createDeferred<MembershipActionResult>();
    const staleFailure = createDeferred<MembershipActionResult>();

    fetchCommunityMembershipMock
      .mockReturnValueOnce(staleFirst.promise)
      .mockReturnValueOnce(freshSecond.promise)
      .mockReturnValueOnce(staleFailure.promise)
      .mockResolvedValueOnce({
        success: true,
        data: { status: "owner", role: "owner" },
      });

    const { result, rerender } = renderHook(
      ({ publicId }) => useCommunityMembership(publicId, 10),
      { initialProps: { publicId: "comm_1" } },
    );

    rerender({ publicId: "comm_2" });

    await act(async () => {
      freshSecond.resolve({
        success: true,
        data: { status: "active", role: "member" },
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.membershipStatus).toBe("active");
    expect(result.current.membershipRole).toBe("member");

    // Late resolution from the superseded request is ignored
    await act(async () => {
      staleFirst.resolve({
        success: true,
        data: { status: "banned", role: null },
      });
    });
    expect(result.current.membershipStatus).toBe("active");
    expect(result.current.membershipRole).toBe("member");
    expect(result.current.membershipError).toBe(false);

    // Late rejection from another superseded request is ignored
    rerender({ publicId: "comm_3" });
    await act(async () => {
      await result.current.loadMembership();
    });
    expect(result.current.membershipStatus).toBe("owner");
    expect(result.current.membershipRole).toBe("owner");

    await act(async () => {
      staleFailure.reject(new Error("Stale failure"));
    });
    expect(result.current.membershipStatus).toBe("owner");
    expect(result.current.membershipRole).toBe("owner");
    expect(result.current.membershipError).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  it("ignores in-flight resolution and rejection after unmount", async () => {
    const first = createDeferred<MembershipActionResult>();
    const second = createDeferred<MembershipActionResult>();

    fetchCommunityMembershipMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const firstRender = renderHook(() => useCommunityMembership("comm_1", 10));
    firstRender.unmount();

    await act(async () => {
      first.resolve({
        success: true,
        data: { status: "active", role: "member" },
      });
    });

    const secondRender = renderHook(() => useCommunityMembership("comm_2", 10));
    secondRender.unmount();

    await act(async () => {
      second.reject(new Error("Unmounted failure"));
    });
  });

  it("joins an active community, increments memberCount, and guards duplicate clicks", async () => {
    const deferred = createDeferred<JoinActionResult>();
    joinCommunityMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    let firstJoin!: Promise<void>;
    let secondJoin!: Promise<void>;
    await act(async () => {
      firstJoin = result.current.handleJoin();
    });
    expect(result.current.isJoining).toBe(true);

    await act(async () => {
      secondJoin = result.current.handleJoin();
    });
    expect(joinCommunityMock).toHaveBeenCalledTimes(1);
    expect(joinCommunityMock).toHaveBeenCalledWith("comm_1");

    await act(async () => {
      deferred.resolve({
        success: true,
        data: { status: "active" },
        message: "Joined Community.",
      });
      await Promise.all([firstJoin, secondJoin]);
    });

    expect(result.current.isJoining).toBe(false);
    expect(result.current.membershipStatus).toBe("active");
    expect(result.current.membershipRole).toBe("member");
    expect(result.current.memberCount).toBe(11);
    expect(toastSuccessMock).toHaveBeenCalledWith("Joined Community.");
  });

  it("handles pending and owner join responses without incrementing memberCount", async () => {
    joinCommunityMock
      .mockResolvedValueOnce({
        success: true,
        data: { status: "pending" },
        message: "Join request sent.",
      })
      .mockResolvedValueOnce({
        success: true,
        data: { status: "owner" },
        message: "Welcome back, owner.",
      });

    const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.handleJoin();
    });
    expect(result.current.membershipStatus).toBe("pending");
    expect(result.current.membershipRole).toBe("member");
    expect(result.current.memberCount).toBe(10);
    expect(toastSuccessMock).toHaveBeenNthCalledWith(1, "Join request sent.");

    await act(async () => {
      await result.current.handleJoin();
    });
    expect(result.current.membershipStatus).toBe("owner");
    expect(result.current.membershipRole).toBe("owner");
    expect(result.current.memberCount).toBe(10);
    expect(toastSuccessMock).toHaveBeenNthCalledWith(2, "Welcome back, owner.");
  });

  it("shows error toasts and keeps state unchanged when join fails, lacks data, or rejects", async () => {
    joinCommunityMock
      .mockResolvedValueOnce({
        success: false,
        message: "Community is full.",
      })
      .mockResolvedValueOnce({
        success: true,
        data: undefined,
        message: "Unexpected response.",
      })
      .mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.handleJoin();
    });
    expect(toastErrorMock).toHaveBeenNthCalledWith(1, "Community is full.");
    expect(result.current.membershipStatus).toBe("none");
    expect(result.current.memberCount).toBe(10);
    expect(result.current.isJoining).toBe(false);

    await act(async () => {
      await result.current.handleJoin();
    });
    expect(toastErrorMock).toHaveBeenNthCalledWith(2, "Unexpected response.");
    expect(result.current.membershipStatus).toBe("none");
    expect(result.current.memberCount).toBe(10);
    expect(result.current.isJoining).toBe(false);

    await act(async () => {
      await result.current.handleJoin();
    });
    expect(toastErrorMock).toHaveBeenNthCalledWith(
      3,
      "Unable to join this Community. Please try again.",
    );
    expect(result.current.membershipStatus).toBe("none");
    expect(result.current.memberCount).toBe(10);
    expect(result.current.isJoining).toBe(false);
  });

  it.each<MembershipStatus>(["none", "pending", "owner", "banned"])(
    "returns false and skips leaving when membershipStatus is %s",
    async (status) => {
      fetchCommunityMembershipMock.mockResolvedValueOnce({
        success: true,
        data: { status, role: status === "owner" ? "owner" : null },
      });

      const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      let leaveResult!: boolean;
      await act(async () => {
        leaveResult = await result.current.handleLeave();
      });

      expect(leaveResult).toBe(false);
      expect(leaveCommunityMock).not.toHaveBeenCalled();
    },
  );

  it("leaves an active community, decrements memberCount, and guards duplicate clicks", async () => {
    fetchCommunityMembershipMock.mockResolvedValueOnce({
      success: true,
      data: { status: "active", role: "member" },
    });

    const deferred = createDeferred<LeaveActionResult>();
    leaveCommunityMock.mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

    await waitFor(() => {
      expect(result.current.membershipStatus).toBe("active");
    });

    let firstLeave!: Promise<boolean>;
    let secondLeaveResult!: boolean;
    await act(async () => {
      firstLeave = result.current.handleLeave();
    });
    expect(result.current.isLeaving).toBe(true);

    await act(async () => {
      secondLeaveResult = await result.current.handleLeave();
    });
    expect(secondLeaveResult).toBe(false);
    expect(leaveCommunityMock).toHaveBeenCalledTimes(1);
    expect(leaveCommunityMock).toHaveBeenCalledWith("comm_1");

    let firstLeaveResult!: boolean;
    await act(async () => {
      deferred.resolve({ success: true, message: "Left Community." });
      firstLeaveResult = await firstLeave;
    });

    expect(firstLeaveResult).toBe(true);
    expect(result.current.isLeaving).toBe(false);
    expect(result.current.membershipStatus).toBe("none");
    expect(result.current.membershipRole).toBeNull();
    expect(result.current.memberCount).toBe(9);
    expect(toastSuccessMock).toHaveBeenCalledWith("Left Community.");
  });

  it("clamps memberCount at 0 when leaving from zero", async () => {
    fetchCommunityMembershipMock.mockResolvedValueOnce({
      success: true,
      data: { status: "active", role: "member" },
    });
    leaveCommunityMock.mockResolvedValueOnce({
      success: true,
      message: "Left Community.",
    });

    const { result } = renderHook(() => useCommunityMembership("comm_1", 0));

    await waitFor(() => {
      expect(result.current.membershipStatus).toBe("active");
    });

    let leaveResult!: boolean;
    await act(async () => {
      leaveResult = await result.current.handleLeave();
    });

    expect(leaveResult).toBe(true);
    expect(result.current.memberCount).toBe(0);
  });

  it("returns false, shows error toast, and keeps state when leave fails or rejects", async () => {
    fetchCommunityMembershipMock.mockResolvedValueOnce({
      success: true,
      data: { status: "active", role: "member" },
    });
    leaveCommunityMock
      .mockResolvedValueOnce({
        success: false,
        message: "Cannot leave right now.",
      })
      .mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useCommunityMembership("comm_1", 10));

    await waitFor(() => {
      expect(result.current.membershipStatus).toBe("active");
    });

    let firstResult!: boolean;
    await act(async () => {
      firstResult = await result.current.handleLeave();
    });
    expect(firstResult).toBe(false);
    expect(toastErrorMock).toHaveBeenNthCalledWith(
      1,
      "Cannot leave right now.",
    );
    expect(result.current.membershipStatus).toBe("active");
    expect(result.current.membershipRole).toBe("member");
    expect(result.current.memberCount).toBe(10);
    expect(result.current.isLeaving).toBe(false);

    let secondResult!: boolean;
    await act(async () => {
      secondResult = await result.current.handleLeave();
    });
    expect(secondResult).toBe(false);
    expect(toastErrorMock).toHaveBeenNthCalledWith(
      2,
      "Unable to leave this Community. Please try again.",
    );
    expect(result.current.membershipStatus).toBe("active");
    expect(result.current.membershipRole).toBe("member");
    expect(result.current.memberCount).toBe(10);
    expect(result.current.isLeaving).toBe(false);
  });
});
