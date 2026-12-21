import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, getUserByClerkIdMock, getCommunityMembershipMock } =
  vi.hoisted(() => ({
    authMock: vi.fn(),
    getUserByClerkIdMock: vi.fn(),
    getCommunityMembershipMock: vi.fn(),
  }));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getCommunityMembership: getCommunityMembershipMock,
}));

import {
  canManageCommunityRequests,
  getAuthenticatedDatabaseUser,
  isValidCommunityId,
  isValidDatabaseUserId,
} from "@/lib/actions/community.helpers";

describe("community.helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getAuthenticatedDatabaseUser", () => {
    it("returns null without querying DB when unauthenticated", async () => {
      authMock.mockResolvedValue({ userId: null });

      const result = await getAuthenticatedDatabaseUser();

      expect(result).toBeNull();
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("returns the database user for an authenticated Clerk ID", async () => {
      const dbUser = { _id: new Types.ObjectId(), clerkId: "user_123" };
      authMock.mockResolvedValue({ userId: "user_123" });
      getUserByClerkIdMock.mockResolvedValue(dbUser);

      const result = await getAuthenticatedDatabaseUser();

      expect(getUserByClerkIdMock).toHaveBeenCalledWith("user_123");
      expect(result).toEqual(dbUser);
    });
  });

  describe("isValidCommunityId", () => {
    it("accepts non-empty strings up to 100 characters", () => {
      expect(isValidCommunityId("abc123")).toBe(true);
      expect(isValidCommunityId("a".repeat(100))).toBe(true);
    });

    it("rejects empty, whitespace-only, or overly long strings", () => {
      expect(isValidCommunityId("")).toBe(false);
      expect(isValidCommunityId("   ")).toBe(false);
      expect(isValidCommunityId("a".repeat(101))).toBe(false);
    });
  });

  describe("isValidDatabaseUserId", () => {
    it("validates 24-character hex ObjectIds", () => {
      expect(isValidDatabaseUserId(new Types.ObjectId().toString())).toBe(true);
      expect(isValidDatabaseUserId("not-an-id")).toBe(false);
    });
  });

  describe("canManageCommunityRequests", () => {
    const communityId = new Types.ObjectId();
    const ownerId = new Types.ObjectId();
    const otherUserId = new Types.ObjectId();

    it("returns true immediately for the community owner", async () => {
      const result = await canManageCommunityRequests(
        { _id: communityId, ownerId: { _id: ownerId } },
        ownerId,
      );

      expect(result).toBe(true);
      expect(getCommunityMembershipMock).not.toHaveBeenCalled();
    });

    it("returns true for an active admin", async () => {
      getCommunityMembershipMock.mockResolvedValue({
        status: "active",
        role: "admin",
      });

      const result = await canManageCommunityRequests(
        { _id: communityId, ownerId: { _id: ownerId } },
        otherUserId,
      );

      expect(result).toBe(true);
      expect(getCommunityMembershipMock).toHaveBeenCalledWith(
        communityId,
        otherUserId,
      );
    });

    it("returns false for regular members, pending admins, or non-members", async () => {
      getCommunityMembershipMock.mockResolvedValueOnce({
        status: "active",
        role: "member",
      });
      expect(
        await canManageCommunityRequests(
          { _id: communityId, ownerId: { _id: ownerId } },
          otherUserId,
        ),
      ).toBe(false);

      getCommunityMembershipMock.mockResolvedValueOnce({
        status: "pending",
        role: "admin",
      });
      expect(
        await canManageCommunityRequests(
          { _id: communityId, ownerId: { _id: ownerId } },
          otherUserId,
        ),
      ).toBe(false);

      getCommunityMembershipMock.mockResolvedValueOnce(null);
      expect(
        await canManageCommunityRequests(
          { _id: communityId, ownerId: null },
          otherUserId,
        ),
      ).toBe(false);
    });
  });
});
