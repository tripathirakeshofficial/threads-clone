import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  getUserByClerkIdMock,
  getExploreCommunitiesMock,
  getJoinedCommunitiesMock,
  getSuggestedCommunitiesMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getExploreCommunitiesMock: vi.fn(),
  getJoinedCommunitiesMock: vi.fn(),
  getSuggestedCommunitiesMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/community.actions", () => ({
  getExploreCommunities: getExploreCommunitiesMock,
}));

vi.mock("@/database/actions/community-discovery.actions", () => ({
  getJoinedCommunities: getJoinedCommunitiesMock,
  getSuggestedCommunities: getSuggestedCommunitiesMock,
}));

import {
  fetchExploreCommunities,
  fetchJoinedCommunities,
  fetchSuggestedCommunities,
} from "@/lib/actions/community-discovery.actions";

describe("lib/actions/community-discovery.actions", () => {
  const userId = new Types.ObjectId();
  const communityId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("fetchExploreCommunities", () => {
    it("rejects invalid listing parameters before checking auth", async () => {
      const result = await fetchExploreCommunities(0, 12, "");

      expect(result).toEqual({
        success: false,
        message: "Invalid Community listing parameters.",
        data: null,
      });
      expect(authMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated users and missing DB profiles", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await fetchExploreCommunities()).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(await fetchExploreCommunities()).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });
    });

    it("returns serialized explore communities with trimmed searchTerm", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getExploreCommunitiesMock.mockResolvedValue({
        communities: [{ _id: communityId, name: "TypeScript" }],
        total: 1,
        page: 2,
        limit: 10,
        totalPages: 1,
      });

      const result = await fetchExploreCommunities(2, 10, "  typescript  ");

      expect(getExploreCommunitiesMock).toHaveBeenCalledWith(
        2,
        10,
        "typescript",
      );
      expect(result).toEqual({
        success: true,
        message: "Communities retrieved successfully.",
        data: {
          communities: [{ _id: communityId.toString(), name: "TypeScript" }],
          total: 1,
          page: 2,
          limit: 10,
          totalPages: 1,
        },
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockRejectedValue(new Error("Clerk down"));

      expect(await fetchExploreCommunities()).toEqual({
        success: false,
        message: "Unable to retrieve Communities. Please try again.",
        data: null,
      });
    });
  });

  describe("fetchJoinedCommunities", () => {
    it("rejects invalid parameters and unauthenticated users", async () => {
      expect(await fetchJoinedCommunities(1, 51)).toEqual({
        success: false,
        message: "Invalid Community listing parameters.",
        data: null,
      });

      authMock.mockResolvedValueOnce({ userId: null });
      expect(await fetchJoinedCommunities()).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });
    });

    it("returns serialized joined communities for the authenticated user", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getJoinedCommunitiesMock.mockResolvedValue({
        communities: [{ _id: communityId, name: "React" }],
        total: 1,
        page: 1,
        limit: 12,
        totalPages: 1,
      });

      const result = await fetchJoinedCommunities(1, 12, "  react ");

      expect(getJoinedCommunitiesMock).toHaveBeenCalledWith(
        userId,
        1,
        12,
        "react",
      );
      expect(result).toEqual({
        success: true,
        message: "Joined Communities retrieved successfully.",
        data: {
          communities: [{ _id: communityId.toString(), name: "React" }],
          total: 1,
          page: 1,
          limit: 12,
          totalPages: 1,
        },
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getJoinedCommunitiesMock.mockRejectedValue(new Error("DB error"));

      expect(await fetchJoinedCommunities()).toEqual({
        success: false,
        message: "Unable to retrieve joined Communities. Please try again.",
        data: null,
      });
    });
  });

  describe("fetchSuggestedCommunities", () => {
    it("rejects invalid parameters and unauthenticated users", async () => {
      expect(await fetchSuggestedCommunities(1, 12, "a".repeat(101))).toEqual({
        success: false,
        message: "Invalid Community listing parameters.",
        data: null,
      });

      authMock.mockResolvedValueOnce({ userId: null });
      expect(await fetchSuggestedCommunities()).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });
    });

    it("returns serialized suggested communities for the authenticated user", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getSuggestedCommunitiesMock.mockResolvedValue({
        communities: [{ _id: communityId, name: "Next.js" }],
        total: 1,
        page: 1,
        limit: 12,
        totalPages: 1,
      });

      const result = await fetchSuggestedCommunities(1, 12, "  next  ");

      expect(getSuggestedCommunitiesMock).toHaveBeenCalledWith(
        userId,
        1,
        12,
        "next",
      );
      expect(result).toEqual({
        success: true,
        message: "Suggested Communities retrieved successfully.",
        data: {
          communities: [{ _id: communityId.toString(), name: "Next.js" }],
          total: 1,
          page: 1,
          limit: 12,
          totalPages: 1,
        },
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getSuggestedCommunitiesMock.mockRejectedValue(new Error("DB error"));

      expect(await fetchSuggestedCommunities()).toEqual({
        success: false,
        message: "Unable to retrieve suggested Communities. Please try again.",
        data: null,
      });
    });
  });
});
