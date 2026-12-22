import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  revalidatePathMock,
  getAuthenticatedDatabaseUserMock,
  canManageCommunityRequestsMock,
  getCommunityByPublicIdMock,
  getPendingCommunityRequestsMock,
  approveCommunityRequestInDbMock,
  rejectCommunityRequestInDbMock,
} = vi.hoisted(() => ({
  revalidatePathMock: vi.fn(),
  getAuthenticatedDatabaseUserMock: vi.fn(),
  canManageCommunityRequestsMock: vi.fn(),
  getCommunityByPublicIdMock: vi.fn(),
  getPendingCommunityRequestsMock: vi.fn(),
  approveCommunityRequestInDbMock: vi.fn(),
  rejectCommunityRequestInDbMock: vi.fn(),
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

vi.mock("@/database/actions/community-request.actions", () => ({
  getPendingCommunityRequests: getPendingCommunityRequestsMock,
  approveCommunityRequest: approveCommunityRequestInDbMock,
  rejectCommunityRequest: rejectCommunityRequestInDbMock,
}));

import {
  approveCommunityRequest,
  fetchPendingCommunityRequests,
  rejectCommunityRequest,
} from "@/lib/actions/community-request.actions";

describe("lib/actions/community-request.actions", () => {
  const reviewerId = new Types.ObjectId();
  const applicantId = new Types.ObjectId();
  const communityId = new Types.ObjectId();

  const mockCommunity = {
    _id: communityId,
    publicId: "ts-devs",
    ownerId: { _id: reviewerId },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("fetchPendingCommunityRequests", () => {
    it("rejects invalid pagination values before checking auth", async () => {
      for (const [page, limit] of [
        [0, 20],
        [1001, 20],
        [1.5, 20],
        [1, 0],
        [1, 51],
      ]) {
        const result = await fetchPendingCommunityRequests(
          "ts-devs",
          page,
          limit,
        );
        expect(result).toEqual({
          success: false,
          message: "Invalid pagination values.",
          data: null,
        });
      }

      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects invalid publicId, unauthenticated users, missing communities, and unauthorized callers", async () => {
      expect(await fetchPendingCommunityRequests("   ")).toEqual({
        success: false,
        message: "Invalid Community identifier.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce(null);
      expect(await fetchPendingCommunityRequests("ts-devs")).toEqual({
        success: false,
        message: "Unauthorized or user profile not found.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce({
        _id: reviewerId,
      });
      getCommunityByPublicIdMock.mockResolvedValueOnce(null);
      expect(await fetchPendingCommunityRequests("ts-devs")).toEqual({
        success: false,
        message: "Community not found.",
        data: null,
      });

      getAuthenticatedDatabaseUserMock.mockResolvedValueOnce({
        _id: reviewerId,
      });
      getCommunityByPublicIdMock.mockResolvedValueOnce(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValueOnce(false);
      expect(await fetchPendingCommunityRequests("ts-devs")).toEqual({
        success: false,
        message: "You do not have permission to view membership requests.",
        data: null,
      });
    });

    it("returns paginated pending requests for an authorized manager", async () => {
      const paginated = {
        requests: [],
        total: 0,
        page: 2,
        limit: 10,
        totalPages: 0,
      };
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);
      getPendingCommunityRequestsMock.mockResolvedValue(paginated);

      const result = await fetchPendingCommunityRequests("  ts-devs  ", 2, 10);

      expect(getCommunityByPublicIdMock).toHaveBeenCalledWith("ts-devs");
      expect(getPendingCommunityRequestsMock).toHaveBeenCalledWith(
        communityId,
        2,
        10,
      );
      expect(result).toEqual({
        success: true,
        message: "Membership requests retrieved successfully.",
        data: paginated,
      });
    });

    it("handles unexpected errors gracefully", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockRejectedValue(new Error("DB down"));

      const result = await fetchPendingCommunityRequests("ts-devs");

      expect(result).toEqual({
        success: false,
        message: "Unable to retrieve membership requests. Please try again.",
        data: null,
      });
      consoleSpy.mockRestore();
    });
  });

  describe("approveCommunityRequest", () => {
    it("rejects invalid applicant IDs and invalid roles before checking auth", async () => {
      expect(await approveCommunityRequest("ts-devs", "not-an-id")).toEqual({
        success: false,
        message: "Invalid applicant identifier.",
        data: null,
      });

      expect(
        await approveCommunityRequest(
          "ts-devs",
          applicantId.toString(),
          "owner",
        ),
      ).toEqual({
        success: false,
        message: "Invalid member role.",
        data: null,
      });

      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects callers without permission to approve", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(false);

      const result = await approveCommunityRequest(
        "ts-devs",
        applicantId.toString(),
      );

      expect(result).toEqual({
        success: false,
        message: "You do not have permission to approve membership requests.",
        data: null,
      });
      expect(approveCommunityRequestInDbMock).not.toHaveBeenCalled();
    });

    it("returns failure without revalidating for not-found and not-pending statuses", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);

      approveCommunityRequestInDbMock.mockResolvedValueOnce({
        status: "not-found",
      });
      const notFound = await approveCommunityRequest(
        "ts-devs",
        applicantId.toString(),
      );
      expect(notFound).toEqual({
        success: false,
        message: "Community is no longer available.",
        data: { status: "not-found" },
      });

      approveCommunityRequestInDbMock.mockResolvedValueOnce({
        status: "not-pending",
      });
      const notPending = await approveCommunityRequest(
        "ts-devs",
        applicantId.toString(),
      );
      expect(notPending).toEqual({
        success: false,
        message: "This membership request is no longer pending.",
        data: { status: "not-pending" },
      });

      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("approves the request with default member role and revalidates all community request paths", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);
      approveCommunityRequestInDbMock.mockResolvedValue({ status: "approved" });

      const result = await approveCommunityRequest(
        "  ts-devs  ",
        applicantId.toString(),
      );

      expect(approveCommunityRequestInDbMock).toHaveBeenCalledWith(
        communityId,
        applicantId,
        reviewerId,
        "member",
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/ts-devs");
      expect(revalidatePathMock).toHaveBeenCalledWith(
        "/communities/ts-devs/requests",
      );
      expect(result).toEqual({
        success: true,
        message: "Membership request approved successfully.",
        data: { status: "approved" },
      });
    });

    it("approves the request with an explicit admin role", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);
      approveCommunityRequestInDbMock.mockResolvedValue({ status: "approved" });

      const result = await approveCommunityRequest(
        "ts-devs",
        applicantId.toString(),
        "admin",
      );

      expect(approveCommunityRequestInDbMock).toHaveBeenCalledWith(
        communityId,
        applicantId,
        reviewerId,
        "admin",
      );
      expect(result.success).toBe(true);
    });

    it("handles unexpected errors gracefully", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockRejectedValue(new Error("DB error"));

      const result = await approveCommunityRequest(
        "ts-devs",
        applicantId.toString(),
      );

      expect(result).toEqual({
        success: false,
        message: "Unable to approve this request. Please try again.",
        data: null,
      });
      consoleSpy.mockRestore();
    });
  });

  describe("rejectCommunityRequest", () => {
    it("rejects invalid applicant IDs before checking auth", async () => {
      const result = await rejectCommunityRequest("ts-devs", "bad-id");

      expect(result).toEqual({
        success: false,
        message: "Invalid applicant identifier.",
        data: null,
      });
      expect(getAuthenticatedDatabaseUserMock).not.toHaveBeenCalled();
    });

    it("rejects callers without permission to reject", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(false);

      const result = await rejectCommunityRequest(
        "ts-devs",
        applicantId.toString(),
      );

      expect(result).toEqual({
        success: false,
        message: "You do not have permission to reject membership requests.",
        data: null,
      });
      expect(rejectCommunityRequestInDbMock).not.toHaveBeenCalled();
    });

    it("returns failure without revalidating for not-found and not-pending statuses", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);

      rejectCommunityRequestInDbMock.mockResolvedValueOnce({
        status: "not-found",
      });
      expect(
        await rejectCommunityRequest("ts-devs", applicantId.toString()),
      ).toEqual({
        success: false,
        message: "Community is no longer available.",
        data: { status: "not-found" },
      });

      rejectCommunityRequestInDbMock.mockResolvedValueOnce({
        status: "not-pending",
      });
      expect(
        await rejectCommunityRequest("ts-devs", applicantId.toString()),
      ).toEqual({
        success: false,
        message: "This membership request is no longer pending.",
        data: { status: "not-pending" },
      });

      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("rejects the request and revalidates all community request paths", async () => {
      getAuthenticatedDatabaseUserMock.mockResolvedValue({ _id: reviewerId });
      getCommunityByPublicIdMock.mockResolvedValue(mockCommunity);
      canManageCommunityRequestsMock.mockResolvedValue(true);
      rejectCommunityRequestInDbMock.mockResolvedValue({ status: "rejected" });

      const result = await rejectCommunityRequest(
        "  ts-devs  ",
        applicantId.toString(),
      );

      expect(rejectCommunityRequestInDbMock).toHaveBeenCalledWith(
        communityId,
        applicantId,
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/ts-devs");
      expect(revalidatePathMock).toHaveBeenCalledWith(
        "/communities/ts-devs/requests",
      );
      expect(result).toEqual({
        success: true,
        message: "Membership request rejected successfully.",
        data: { status: "rejected" },
      });
    });

    it("handles unexpected errors gracefully", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      getAuthenticatedDatabaseUserMock.mockRejectedValue(new Error("DB error"));

      const result = await rejectCommunityRequest(
        "ts-devs",
        applicantId.toString(),
      );

      expect(result).toEqual({
        success: false,
        message: "Unable to reject this request. Please try again.",
        data: null,
      });
      consoleSpy.mockRestore();
    });
  });
});
