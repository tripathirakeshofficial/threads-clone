import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  revalidatePathMock,
  getAuthenticatedDatabaseUserMock,
  getCommunityByPublicIdMock,
  getCommunityMembershipMock,
  joinCommunityInDbMock,
  leaveCommunityInDbMock,
} = vi.hoisted(() => ({
  revalidatePathMock: vi.fn(),
  getAuthenticatedDatabaseUserMock: vi.fn(),
  getCommunityByPublicIdMock: vi.fn(),
  getCommunityMembershipMock: vi.fn(),
  joinCommunityInDbMock: vi.fn(),
  leaveCommunityInDbMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/actions/community.helpers", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/actions/community.helpers")>();
  return {
    ...actual,
    getAuthenticatedDatabaseUser: getAuthenticatedDatabaseUserMock,
  };
});

vi.mock("@/database/actions/community.actions", () => ({
  getCommunityByPublicId: getCommunityByPublicIdMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getCommunityMembership: getCommunityMembershipMock,
  joinCommunity: joinCommunityInDbMock,
  leaveCommunity: leaveCommunityInDbMock,
}));

import {
  fetchCommunityMembership,
  joinCommunity,
  leaveCommunity,
} from "@/lib/actions/community-membership.actions";

describe("lib/actions/community-membership.actions", () => {
  const userId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const communityId = new Types.ObjectId();

  const mockCommunity = {
    _id: communityId,
    publicId: "ts-devs",
    ownerId: { _id: ownerId },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("fetchCommunityMembership", () => {
    it("rejects invalid publicId, unauthenticated users, and missing communities", async () => {
      expect(await fetchCommunityMembership("   ")).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce(null);
      expect(await fetchCommunityMembership("ts-devs")).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValueOnce(null);
      expect(await fetchCommunityMembership("ts-devs")).toEqual({
        success: false,
        message: "Community not found.",
        data: null,
      });
    });

    it("returns owner status without querying membership when caller is owner", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);

      const result = await fetchCommunityMembership("  ts-devs  ");

      expect(getCommunityMembershipMock).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: "Community owner.",
        data: { status: "owner", role: "owner" },
      });
    });

    it("returns existing membership status and role", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      getCommunityMembershipMock.mockResolvedValue({
        status: "active",
        role: "admin",
      });

      const result = await fetchCommunityMembership("ts-devs");

      expect(getCommunityMembershipMock).toHaveBeenCalledWith(
        communityId,
        userId,
      );
      expect(result).toEqual({
        success: true,
        message: "Membership retrieved successfully.",
        data: { status: "active", role: "admin" },
      });
    });

    it("returns none when no membership record exists or ownerId is missing", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue({
        ...mockCommunity,
        ownerId: null,
      });
      getCommunityMembershipMock.mockResolvedValue(null);

      const result = await fetchCommunityMembership("ts-devs");

      expect(getCommunityMembershipMock).toHaveBeenCalledWith(
        communityId,
        userId,
      );
      expect(result).toEqual({
        success: true,
        message: "No membership found.",
        data: { status: "none", role: null },
      });
    });

    it("returns a generic failure when fetching membership throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockRejectedValue(new Error("DB error"));

      try {
        const result = await fetchCommunityMembership("ts-devs");

        expect(result).toEqual({
          success: false,
          message: "Unable to retrieve membership. Please try again.",
          data: null,
        });
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "Failed to fetch community membership:",
          expect.any(Error),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });

  describe("joinCommunity", () => {
    it("returns context failure when publicId is invalid", async () => {
      const result = await joinCommunity("   ");

      expect(result).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });
      expect(joinCommunityInDbMock).not.toHaveBeenCalled();
    });

    it("joins and revalidates paths for active and pending results", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      joinCommunityInDbMock.mockResolvedValueOnce({ status: "active" });

      const activeResult = await joinCommunity("ts-devs");

      expect(activeResult.success).toBe(true);
      expect(activeResult.message).toBe("You have joined this Community.");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/ts-devs");

      vi.clearAllMocks();
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      joinCommunityInDbMock.mockResolvedValueOnce({ status: "pending" });

      const pendingResult = await joinCommunity("ts-devs");

      expect(pendingResult.success).toBe(true);
      expect(pendingResult.message).toBe(
        "Your membership request has been submitted.",
      );
      expect(revalidatePathMock).toHaveBeenCalledTimes(2);
    });

    it("skips revalidation when caller is already the owner", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      joinCommunityInDbMock.mockResolvedValue({ status: "owner" });

      const result = await joinCommunity("ts-devs");

      expect(result.success).toBe(true);
      expect(result.message).toBe("You already own this Community.");
      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("returns failure for banned or not-found results", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      joinCommunityInDbMock.mockResolvedValueOnce({ status: "banned" });

      const banned = await joinCommunity("ts-devs");
      expect(banned.success).toBe(false);
      expect(banned.message).toBe("You cannot join this Community.");
      expect(revalidatePathMock).not.toHaveBeenCalled();

      joinCommunityInDbMock.mockResolvedValueOnce({ status: "not-found" });

      const notFound = await joinCommunity("ts-devs");
      expect(notFound.success).toBe(false);
      expect(notFound.message).toBe("Community is no longer available.");
    });

    it("falls back to a generic message for unrecognized join statuses", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      joinCommunityInDbMock.mockResolvedValueOnce({ status: "unknown" });

      const result = await joinCommunity("ts-devs");

      expect(result).toEqual({
        success: true,
        message: "Membership status retrieved.",
        data: { status: "unknown" },
      });
      expect(revalidatePathMock).toHaveBeenCalledTimes(2);
    });

    it("returns a generic failure when joining throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      joinCommunityInDbMock.mockRejectedValue(new Error("DB error"));

      try {
        const result = await joinCommunity("ts-devs");

        expect(result).toEqual({
          success: false,
          message:
            "Unable to process your membership request. Please try again.",
          data: null,
        });
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "Failed to join community:",
          expect.any(Error),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });

  describe("leaveCommunity", () => {
    it("returns context failure when publicId is invalid", async () => {
      const result = await leaveCommunity("   ");

      expect(result).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });
      expect(leaveCommunityInDbMock).not.toHaveBeenCalled();
    });

    it("leaves the community and revalidates paths", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      leaveCommunityInDbMock.mockResolvedValue({ status: "left" });

      const result = await leaveCommunity("ts-devs");

      expect(result.success).toBe(true);
      expect(result.message).toBe("You have left this Community.");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/ts-devs");
    });

    it("returns failure without revalidating when caller is owner, not a member, or status is unrecognized", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      leaveCommunityInDbMock.mockResolvedValueOnce({ status: "owner" });

      const ownerResult = await leaveCommunity("ts-devs");
      expect(ownerResult.success).toBe(false);
      expect(ownerResult.message).toBe(
        "The Community owner cannot leave their own Community.",
      );
      expect(revalidatePathMock).not.toHaveBeenCalled();

      leaveCommunityInDbMock.mockResolvedValueOnce({ status: "not-member" });

      const nonMemberResult = await leaveCommunity("ts-devs");
      expect(nonMemberResult.success).toBe(false);
      expect(nonMemberResult.message).toBe(
        "You are not an active member of this Community.",
      );

      leaveCommunityInDbMock.mockResolvedValueOnce({ status: "unknown" });

      const unknownResult = await leaveCommunity("ts-devs");
      expect(unknownResult).toEqual({
        success: false,
        message: "Unable to leave this Community.",
        data: { status: "unknown" },
      });
      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("returns a generic failure when leaving throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      leaveCommunityInDbMock.mockRejectedValue(new Error("DB error"));

      try {
        const result = await leaveCommunity("ts-devs");

        expect(result).toEqual({
          success: false,
          message: "Unable to leave this Community. Please try again.",
          data: null,
        });
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "Failed to leave community:",
          expect.any(Error),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });
});
