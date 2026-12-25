import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authProtectMock,
  redirectMock,
  getUserByClerkIdMock,
  connectToDatabaseMock,
  userFindByIdMock,
  getActivityFeedMock,
  activityFeedClientMock,
} = vi.hoisted(() => ({
  authProtectMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  connectToDatabaseMock: vi.fn(),
  userFindByIdMock: vi.fn(),
  getActivityFeedMock: vi.fn(),
  activityFeedClientMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: {
    protect: authProtectMock,
  },
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findById: userFindByIdMock,
  },
}));

vi.mock("@/database/actions/activity.actions", () => ({
  getActivityFeed: getActivityFeedMock,
}));

vi.mock("@/components/activity/ActivityFeedClient", () => ({
  default: activityFeedClientMock,
}));

import ActivityPage from "@/app/(root)/activity/page";

const makeLeanChain = <T,>(result: T) => ({
  select: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(result),
});

describe("app/(root)/activity/page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    activityFeedClientMock.mockImplementation(() => (
      <div data-testid="activity-feed-client" />
    ));
  });

  it("redirects to /onboarding when the Clerk user has no database profile", async () => {
    authProtectMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(ActivityPage({})).rejects.toThrow("NEXT_REDIRECT:/onboarding");
    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
    expect(getActivityFeedMock).not.toHaveBeenCalled();
  });

  it("renders the activity page with a valid tab filter and readActivityIds", async () => {
    const initialFeed = { items: [], nextCursor: null, hasMore: false };
    authProtectMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice",
    });
    userFindByIdMock.mockReturnValueOnce(
      makeLeanChain({ readActivityIds: ["reply:1"] }),
    );
    getActivityFeedMock.mockResolvedValueOnce(initialFeed);

    render(
      await ActivityPage({
        searchParams: Promise.resolve({ tab: "follows" }),
      }),
    );

    expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
    expect(userFindByIdMock).toHaveBeenCalledWith("user_1");
    expect(getActivityFeedMock).toHaveBeenCalledWith("user_1", {
      filter: "follows",
      limit: 20,
    });
    expect(
      screen.getByRole("heading", { name: "Activity" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("activity-feed-client")).toBeInTheDocument();
    expect(activityFeedClientMock.mock.calls[0][0]).toEqual({
      initialFeed,
      initialFilter: "follows",
      initialReadActivityIds: ["reply:1"],
    });
  });

  it("falls back to 'all' filter and empty readActivityIds for invalid tab or missing userDoc", async () => {
    const initialFeed = { items: [], nextCursor: null, hasMore: false };
    authProtectMock.mockResolvedValueOnce({ userId: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "user_1",
      username: "alice",
    });
    userFindByIdMock.mockReturnValueOnce(makeLeanChain(null));
    getActivityFeedMock.mockResolvedValueOnce(initialFeed);

    render(
      await ActivityPage({
        searchParams: Promise.resolve({ tab: "invalid_tab" }),
      }),
    );

    expect(getActivityFeedMock).toHaveBeenCalledWith("user_1", {
      filter: "all",
      limit: 20,
    });
    expect(activityFeedClientMock.mock.calls[0][0]).toEqual({
      initialFeed,
      initialFilter: "all",
      initialReadActivityIds: [],
    });
  });
});
