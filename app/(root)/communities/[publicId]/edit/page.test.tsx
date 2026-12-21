import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  notFoundMock,
  fetchCommunityByPublicIdMock,
  fetchCommunityMembershipMock,
  communityFormMock,
} = vi.hoisted(() => ({
  notFoundMock: vi.fn(),
  fetchCommunityByPublicIdMock: vi.fn(),
  fetchCommunityMembershipMock: vi.fn(),
  communityFormMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
}));

vi.mock("@/lib/actions/community.actions", () => ({
  fetchCommunityByPublicId: fetchCommunityByPublicIdMock,
}));

vi.mock("@/lib/actions/community-membership.actions", () => ({
  fetchCommunityMembership: fetchCommunityMembershipMock,
}));

vi.mock("@/components/forms/CommunityForm", () => ({
  default: communityFormMock,
}));

import EditCommunityPage from "@/app/(root)/communities/[publicId]/edit/page";

const baseCommunity = {
  publicId: "comm_123",
  name: "TypeScript Devs",
  description: "TypeScript discussions",
  image: "https://utfs.io/f/ts.png",
  rules: ["Be respectful"],
  visibility: "private" as const,
};

describe("app/(root)/communities/[publicId]/edit/page", () => {
  beforeEach(() => {
    notFoundMock.mockImplementation(() => {
      throw new Error("NEXT_NOT_FOUND");
    });
    communityFormMock.mockImplementation(() => (
      <div data-testid="community-form" />
    ));
  });

  it.each([
    {
      label: "community fetch fails",
      communityResult: { success: false, message: "Not found" },
      membershipResult: { success: true, data: { role: "owner" } },
    },
    {
      label: "community data is empty",
      communityResult: { success: true, data: null },
      membershipResult: { success: true, data: { role: "owner" } },
    },
    {
      label: "membership fetch fails",
      communityResult: { success: true, data: baseCommunity },
      membershipResult: { success: false, message: "Forbidden" },
    },
    {
      label: "membership data is empty",
      communityResult: { success: true, data: baseCommunity },
      membershipResult: { success: true, data: null },
    },
  ])(
    "calls notFound when $label",
    async ({ communityResult, membershipResult }) => {
      fetchCommunityByPublicIdMock.mockResolvedValueOnce(communityResult);
      fetchCommunityMembershipMock.mockResolvedValueOnce(membershipResult);

      await expect(
        EditCommunityPage({
          params: Promise.resolve({ publicId: "comm_123" }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(fetchCommunityByPublicIdMock).toHaveBeenCalledWith("comm_123");
      expect(fetchCommunityMembershipMock).toHaveBeenCalledWith("comm_123");
      expect(communityFormMock).not.toHaveBeenCalled();
    },
  );

  it.each(["member", "moderator"])(
    "calls notFound when viewer role is %s",
    async (role) => {
      fetchCommunityByPublicIdMock.mockResolvedValueOnce({
        success: true,
        data: baseCommunity,
      });
      fetchCommunityMembershipMock.mockResolvedValueOnce({
        success: true,
        data: { role },
      });

      await expect(
        EditCommunityPage({
          params: Promise.resolve({ publicId: "comm_123" }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(communityFormMock).not.toHaveBeenCalled();
    },
  );

  it("renders the edit form with community data for owners", async () => {
    fetchCommunityByPublicIdMock.mockResolvedValueOnce({
      success: true,
      data: baseCommunity,
    });
    fetchCommunityMembershipMock.mockResolvedValueOnce({
      success: true,
      data: { role: "owner" },
    });

    render(
      await EditCommunityPage({
        params: Promise.resolve({ publicId: "comm_123" }),
      }),
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Edit Community" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Update your Community information, rules, and visibility.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("community-form")).toBeInTheDocument();
    expect(communityFormMock.mock.calls[0][0]).toEqual({
      community: baseCommunity,
    });
  });

  it("renders the edit form for admins and normalizes missing optional fields", async () => {
    fetchCommunityByPublicIdMock.mockResolvedValueOnce({
      success: true,
      data: {
        publicId: "comm_456",
        name: "Minimal Group",
        visibility: "public",
      },
    });
    fetchCommunityMembershipMock.mockResolvedValueOnce({
      success: true,
      data: { role: "admin" },
    });

    render(
      await EditCommunityPage({
        params: Promise.resolve({ publicId: "comm_456" }),
      }),
    );

    expect(communityFormMock.mock.calls[0][0]).toEqual({
      community: {
        publicId: "comm_456",
        name: "Minimal Group",
        description: "",
        image: "",
        rules: [],
        visibility: "public",
      },
    });
  });
});
