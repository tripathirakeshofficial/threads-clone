import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  connectToDatabaseMock,
  userFindOneMock,
  getFollowingListMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  connectToDatabaseMock: vi.fn(),
  userFindOneMock: vi.fn(),
  getFollowingListMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database/index", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findOne: userFindOneMock,
  },
}));

vi.mock("@/database/actions/follow.actions", () => ({
  getFollowingList: getFollowingListMock,
}));

import { GET } from "@/app/api/users/following/route";

describe("GET /api/users/following", () => {
  const userId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
  });

  it("returns 401 when unauthenticated", async () => {
    authMock.mockResolvedValueOnce({ userId: null });

    const res = await GET();
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("returns empty users list when current user record is missing", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce(null),
      }),
    });

    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ users: [] });
    expect(getFollowingListMock).not.toHaveBeenCalled();
  });

  it("returns mapped following users with default avatar fallback", async () => {
    authMock.mockResolvedValueOnce({ userId: "clerk_1" });
    userFindOneMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValueOnce({ _id: userId }),
      }),
    });
    getFollowingListMock.mockResolvedValueOnce([
      {
        _id: "u2",
        name: "Bob",
        username: "bob",
        image: "",
        isPrivate: true,
      },
      {
        _id: "u3",
        name: "Alice",
        username: "alice",
        image: "https://example.com/alice.png",
        isPrivate: false,
      },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      users: [
        {
          id: "u2",
          name: "Bob",
          username: "bob",
          image: "/assets/profile.svg",
          isPrivate: true,
        },
        {
          id: "u3",
          name: "Alice",
          username: "alice",
          image: "https://example.com/alice.png",
          isPrivate: false,
        },
      ],
    });
    expect(getFollowingListMock).toHaveBeenCalledWith(String(userId));
  });

  it("returns 500 on unexpected errors", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    authMock.mockRejectedValueOnce(new Error("Auth failed"));

    const res = await GET();
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({
      error: "Unable to load following list",
    });
    consoleErrorSpy.mockRestore();
  });
});
