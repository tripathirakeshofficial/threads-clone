import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  revalidatePathMock,
  getAuthenticatedDatabaseUserMock,
  canManageCommunityRequestsMock,
  getCommunityByPublicIdMock,
  getActiveCommunityMembershipMock,
  getCommunityMemberDirectoryMock,
  updateCommunityMemberRoleInDbMock,
} = vi.hoisted(() => ({
  revalidatePathMock: vi.fn(),
  getAuthenticatedDatabaseUserMock: vi.fn(),
  canManageCommunityRequestsMock: vi.fn(),
  getCommunityByPublicIdMock: vi.fn(),
  getActiveCommunityMembershipMock: vi.fn(),
  getCommunityMemberDirectoryMock: vi.fn(),
  updateCommunityMemberRoleInDbMock: vi.fn(),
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
    canManageCommunityRequests: canManageCommunityRequestsMock,
  };
});

vi.mock("@/database/actions/community.actions", () => ({
  getCommunityByPublicId: getCommunityByPublicIdMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getActiveCommunityMembership: getActiveCommunityMembershipMock,
}));

vi.mock("@/database/actions/community-member-directory.actions", () => ({
  getCommunityMemberDirectory: getCommunityMemberDirectoryMock,
  updateCommunityMemberRole: updateCommunityMemberRoleInDbMock,
}));

import {
  fetchCommunityMemberDirectory,
  updateCommunityMemberRole,
} from "@/lib/actions/community-member-directory.actions";

describe("lib/actions/community-member-directory.actions", () => {
  const userId = new Types.ObjectId();
  const targetUserId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const communityId = new Types.ObjectId();

  const publicCommunity = {
    _id: communityId,
    publicId: "ts-devs",
    visibility: "public" as const,
    ownerId: { _id: ownerId },
  };

  const privateCommunity = {
    ...publicCommunity,
    visibility: "private" as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("fetchCommunityMemberDirectory", () => {
    it("rejects invalid publicId, pagination, and searchTerm before checking auth", async () => {
      expect(await fetchCommunityMemberDirectory("   ")).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });

      for (const [page, limit] of [
        [0, 12],
        [1.5, 12],
        [1, 0],
        [1, 51],
      ]) {
        expect(
          await fetchCommunityMemberDirectory("ts-devs", page, limit),
        ).toEqual({
          success: false,
          message: "Invalid pagination parameters.",
          data: null,
        });
      }

      expect(
        await fetchCommunityMemberDirectory("ts-devs", 1, 12, "a".repeat(101)),
      ).toEqual({
        success: false,
        message: "Invalid search term.",
        data: null,
      });

      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated users and missing communities or owners", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce(null);
      expect(await fetchCommunityMemberDirectory("ts-devs")).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValueOnce(null);
      expect(await fetchCommunityMemberDirectory("ts-devs")).toEqual({
        success: false,
        message: "Community not found.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValueOnce({
        ...publicCommunity,
        ownerId: null,
      });
      expect(await fetchCommunityMemberDirectory("ts-devs")).toEqual({
        success: false,
        message: "Community not found.",
        data: null,
      });
    });

    it("blocks non-members from viewing a private community directory", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(privateCommunity);
      getActiveCommunityMembershipMock.mockResolvedValue(null);

      const result = await fetchCommunityMemberDirectory("ts-devs");

      expect(getActiveCommunityMembershipMock).toHaveBeenCalledWith(
        communityId,
        userId,
      );
      expect(getCommunityMemberDirectoryMock).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: "You must be an active member to view this directory.",
        data: null,
      });
    });

    it("allows an active member to view a private community directory", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(privateCommunity);
      getActiveCommunityMembershipMock.mockResolvedValue({
        status: "active",
        role: "member",
      });
      getCommunityMemberDirectoryMock.mockResolvedValue({
        members: [{ _id: userId, name: "Jane" }],
        total: 1,
        page: 1,
        limit: 12,
        totalPages: 1,
      });

      const result = await fetchCommunityMemberDirectory(
        "ts-devs",
        1,
        12,
        "jane",
      );

      expect(getCommunityMemberDirectoryMock).toHaveBeenCalledWith(
        communityId,
        ownerId,
        1,
        12,
        "jane",
      );
      expect(result).toEqual({
        success: true,
        message: "Community members retrieved successfully.",
        data: {
          members: [{ _id: userId.toString(), name: "Jane" }],
          total: 1,
          page: 1,
          limit: 12,
          totalPages: 1,
          canManageRoles: false,
          currentUserId: userId.toString(),
        },
      });
    });

    it("allows the owner to view a private community with canManageRoles true without checking membership", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue(privateCommunity);
      getCommunityMemberDirectoryMock.mockResolvedValue({
        members: [],
        total: 0,
        page: 1,
        limit: 12,
        totalPages: 0,
      });

      const result = await fetchCommunityMemberDirectory("  ts-devs  ");

      expect(getCommunityByPublicIdMock).toHaveBeenCalledWith("ts-devs");
      expect(getActiveCommunityMembershipMock).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({
        canManageRoles: true,
        currentUserId: ownerId.toString(),
      });
    });

    it("allows any authenticated user to view a public community and checks role management eligibility", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(publicCommunity);
      getActiveCommunityMembershipMock.mockResolvedValue({
        status: "active",
        role: "admin",
      });
      getCommunityMemberDirectoryMock.mockResolvedValue({
        members: [],
        total: 0,
        page: 2,
        limit: 20,
        totalPages: 0,
      });

      const result = await fetchCommunityMemberDirectory(
        "ts-devs",
        2,
        20,
        "dev",
      );

      expect(getActiveCommunityMembershipMock).toHaveBeenCalledWith(
        communityId,
        userId,
      );
      expect(getCommunityMemberDirectoryMock).toHaveBeenCalledWith(
        communityId,
        ownerId,
        2,
        20,
        "dev",
      );
      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({
        canManageRoles: true,
        currentUserId: userId.toString(),
      });
    });

    it("handles unexpected errors gracefully", async () => {
      getAuthenticatedDatabaseUserMock.mockRejectedValue(new Error("DB error"));

      const result = await fetchCommunityMemberDirectory("ts-devs");

      expect(result).toEqual({
        success: false,
        message: "Unable to retrieve Community members. Please try again.",
        data: null,
      });
    });
  });

  describe("updateCommunityMemberRole", () => {
    it("rejects invalid publicId, targetUserId, and role before checking auth", async () => {
      expect(
        await updateCommunityMemberRole(
          "   ",
          targetUserId.toString(),
          "moderator",
        ),
      ).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });

      expect(
        await updateCommunityMemberRole("ts-devs", "bad-id", "moderator"),
      ).toEqual({
        success: false,
        message: "Invalid member identifier.",
        data: null,
      });

      expect(
        await updateCommunityMemberRole(
          "ts-devs",
          targetUserId.toString(),
          "owner",
        ),
      ).toEqual({
        success: false,
        message: "Invalid member role.",
        data: null,
      });

      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated users, missing communities, and unauthorized callers", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce(null);
      expect(
        await updateCommunityMemberRole(
          "ts-devs",
          targetUserId.toString(),
          "admin",
        ),
      ).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValueOnce(null);
      expect(
        await updateCommunityMemberRole(
          "ts-devs",
          targetUserId.toString(),
          "admin",
        ),
      ).toEqual({
        success: false,
        message: "Community not found.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValueOnce(publicCommunity);
      canManageCommunityRequestsMock.mockResolvedValueOnce(false);
      expect(
        await updateCommunityMemberRole(
          "ts-devs",
          targetUserId.toString(),
          "admin",
        ),
      ).toEqual({
        success: false,
        message: "You do not have permission to manage member roles.",
        data: null,
      });
    });

    it("prevents changing the community owner's role or your own role", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(publicCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);

      expect(
        await updateCommunityMemberRole(
          "ts-devs",
          ownerId.toString(),
          "member",
        ),
      ).toEqual({
        success: false,
        message: "The Community owner's role cannot be changed.",
        data: null,
      });

      expect(
        await updateCommunityMemberRole("ts-devs", userId.toString(), "member"),
      ).toEqual({
        success: false,
        message: "You cannot change your own role.",
        data: null,
      });

      expect(updateCommunityMemberRoleInDbMock).not.toHaveBeenCalled();
    });

    it("returns failure when active member is not found", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue(publicCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);
      updateCommunityMemberRoleInDbMock.mockResolvedValue(null);

      const result = await updateCommunityMemberRole(
        "ts-devs",
        targetUserId.toString(),
        "moderator",
      );

      expect(result).toEqual({
        success: false,
        message: "Active member not found in this Community.",
        data: null,
      });
      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("updates an active member's role and revalidates the community path", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue(publicCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);
      updateCommunityMemberRoleInDbMock.mockResolvedValue({
        userId: targetUserId,
        role: "moderator",
      });

      const result = await updateCommunityMemberRole(
        "  ts-devs  ",
        targetUserId.toString(),
        "moderator",
      );

      expect(updateCommunityMemberRoleInDbMock).toHaveBeenCalledWith(
        communityId,
        targetUserId,
        "moderator",
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/ts-devs");
      expect(result).toEqual({
        success: true,
        message: "Member role updated successfully.",
        data: {
          userId: targetUserId.toString(),
          role: "moderator",
        },
      });
    });

    it("handles unexpected errors gracefully", async () => {
      getAuthenticatedDatabaseUserMock.mockRejectedValue(new Error("DB error"));

      const result = await updateCommunityMemberRole(
        "ts-devs",
        targetUserId.toString(),
        "admin",
      );

      expect(result).toEqual({
        success: false,
        message: "Unable to update member role. Please try again.",
        data: null,
      });
    });
  });
});
