import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  revalidatePathMock,
  getAuthenticatedDatabaseUserMock,
  createCommunityInDbMock,
  getCommunityByPublicIdMock,
  updateCommunityInDbMock,
  getActiveCommunityMembershipMock,
  getCommunityMemberCountMock,
} = vi.hoisted(() => ({
  revalidatePathMock: vi.fn(),
  getAuthenticatedDatabaseUserMock: vi.fn(),
  createCommunityInDbMock: vi.fn(),
  getCommunityByPublicIdMock: vi.fn(),
  updateCommunityInDbMock: vi.fn(),
  getActiveCommunityMembershipMock: vi.fn(),
  getCommunityMemberCountMock: vi.fn(),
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
  createCommunity: createCommunityInDbMock,
  getCommunityByPublicId: getCommunityByPublicIdMock,
  updateCommunity: updateCommunityInDbMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getActiveCommunityMembership: getActiveCommunityMembershipMock,
  getCommunityMemberCount: getCommunityMemberCountMock,
}));

import {
  createCommunity,
  fetchCommunityByPublicId,
  updateCommunity,
} from "@/lib/actions/community.actions";

describe("lib/actions/community.actions", () => {
  const userId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const communityId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createCommunity", () => {
    it("rejects invalid input before checking auth", async () => {
      const result = await createCommunity({
        name: "ab",
        visibility: "public",
      });

      expect(result.success).toBe(false);
      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated users", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue(null);

      const result = await createCommunity({
        name: "TypeScript",
        visibility: "public",
      });

      expect(result).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });
    });

    it("creates a community and revalidates /communities", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      createCommunityInDbMock.mockResolvedValue({
        _id: communityId,
        publicId: "ts-devs",
        name: "TypeScript",
        visibility: "public",
      });

      const result = await createCommunity({
        name: "  TypeScript  ",
        visibility: "public",
      });

      expect(createCommunityInDbMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "TypeScript",
          visibility: "public",
          ownerId: userId,
        }),
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities");
      expect(result.success).toBe(true);
      expect(result.data.publicId).toBe("ts-devs");
    });

    it("returns a generic failure when creating a community throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      createCommunityInDbMock.mockRejectedValue(new Error("DB write failed"));

      try {
        const result = await createCommunity({
          name: "TypeScript",
          visibility: "public",
        });

        expect(result).toEqual({
          success: false,
          message: "Unable to create Community. Please try again.",
          data: null,
        });
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "Failed to create community:",
          expect.any(Error),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });

  describe("fetchCommunityByPublicId", () => {
    it("rejects invalid publicId before checking auth", async () => {
      const result = await fetchCommunityByPublicId("   ");

      expect(result).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });
      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated users", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue(null);

      const result = await fetchCommunityByPublicId("ts-devs");

      expect(result).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });
      expect(getCommunityByPublicIdMock).not.toHaveBeenCalled();
    });

    it("returns community data with memberCount", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue({
        _id: communityId,
        publicId: "ts-devs",
        name: "TypeScript",
      });
      getCommunityMemberCountMock.mockResolvedValue(14);

      const result = await fetchCommunityByPublicId("  ts-devs  ");

      expect(getCommunityByPublicIdMock).toHaveBeenCalledWith("ts-devs");
      expect(getCommunityMemberCountMock).toHaveBeenCalledWith(communityId);
      expect(result.success).toBe(true);
      expect(result.data.memberCount).toBe(14);
    });

    it("returns failure when community is not found", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(null);

      const result = await fetchCommunityByPublicId("missing-id");

      expect(result.success).toBe(false);
      expect(result.message).toBe("Community not found.");
    });

    it("returns a generic failure when fetching a community throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockRejectedValue(new Error("DB read failed"));

      try {
        const result = await fetchCommunityByPublicId("ts-devs");

        expect(result).toEqual({
          success: false,
          message: "Unable to retrieve Community. Please try again.",
          data: null,
        });
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "Failed to fetch community:",
          expect.any(Error),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });

  describe("updateCommunity", () => {
    const validPayload = {
      name: "Updated Name",
      visibility: "private" as const,
    };

    it("rejects invalid publicId before checking auth or validating payload", async () => {
      const result = await updateCommunity("   ", validPayload);

      expect(result).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });
      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects invalid payload before checking auth", async () => {
      const result = await updateCommunity("ts-devs", {
        name: "ab",
        visibility: "private",
      });

      expect(result).toEqual({
        success: false,
        message: "Invalid Community information. Please check your inputs.",
        data: null,
      });
      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated users", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue(null);

      const result = await updateCommunity("ts-devs", validPayload);

      expect(result).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });
      expect(getCommunityByPublicIdMock).not.toHaveBeenCalled();
    });

    it("returns failure when community is not found", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue(null);

      const result = await updateCommunity("missing-id", validPayload);

      expect(result).toEqual({
        success: false,
        message: "Community not found.",
        data: null,
      });
      expect(updateCommunityInDbMock).not.toHaveBeenCalled();
    });

    it("allows the owner to update without checking membership", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue({
        _id: communityId,
        ownerId: { _id: ownerId },
      });
      updateCommunityInDbMock.mockResolvedValue({
        _id: communityId,
        name: "Updated Name",
      });

      const result = await updateCommunity("ts-devs", validPayload);

      expect(getActiveCommunityMembershipMock).not.toHaveBeenCalled();
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/ts-devs");
      expect(revalidatePathMock).toHaveBeenCalledWith(
        "/communities/ts-devs/edit",
      );
      expect(result.success).toBe(true);
    });

    it("allows an active admin to update", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue({
        _id: communityId,
        ownerId: { _id: ownerId },
      });
      getActiveCommunityMembershipMock.mockResolvedValue({ role: "admin" });
      updateCommunityInDbMock.mockResolvedValue({
        _id: communityId,
        name: "Updated Name",
      });

      const result = await updateCommunity("ts-devs", validPayload);

      expect(result.success).toBe(true);
      expect(updateCommunityInDbMock).toHaveBeenCalledWith(
        communityId,
        expect.objectContaining({
          name: "Updated Name",
          visibility: "private",
        }),
      );
    });

    it("blocks a regular member from updating", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue({
        _id: communityId,
        ownerId: { _id: ownerId },
      });
      getActiveCommunityMembershipMock.mockResolvedValue({ role: "member" });

      const result = await updateCommunity("ts-devs", validPayload);

      expect(result.success).toBe(false);
      expect(result.message).toBe(
        "You do not have permission to edit this Community.",
      );
      expect(updateCommunityInDbMock).not.toHaveBeenCalled();
    });

    it("blocks callers when ownerId is missing and no active membership exists", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: userId });
      getCommunityByPublicIdMock.mockResolvedValue({
        _id: communityId,
        ownerId: null,
      });
      getActiveCommunityMembershipMock.mockResolvedValue(null);

      const result = await updateCommunity("ts-devs", validPayload);

      expect(result).toEqual({
        success: false,
        message: "You do not have permission to edit this Community.",
        data: null,
      });
      expect(updateCommunityInDbMock).not.toHaveBeenCalled();
    });

    it("returns failure without revalidating when database update returns null", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue({
        _id: communityId,
        ownerId: { _id: ownerId },
      });
      updateCommunityInDbMock.mockResolvedValue(null);

      const result = await updateCommunity("ts-devs", validPayload);

      expect(result).toEqual({
        success: false,
        message: "Unable to update Community. It may no longer be available.",
        data: null,
      });
      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("returns a generic failure when updating a community throws", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: ownerId });
      getCommunityByPublicIdMock.mockResolvedValue({
        _id: communityId,
        ownerId: { _id: ownerId },
      });
      updateCommunityInDbMock.mockRejectedValue(new Error("DB update failed"));

      try {
        const result = await updateCommunity("ts-devs", validPayload);

        expect(result).toEqual({
          success: false,
          message: "Unable to update Community. Please try again.",
          data: null,
        });
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "Failed to update community:",
          expect.any(Error),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });
});
