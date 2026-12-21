import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  notFoundMock,
  fetchCommunityByPublicIdMock,
  communityHeaderMock,
  communityMemberDirectoryMock,
  communityTabsMock,
} = vi.hoisted(() => ({
  notFoundMock: vi.fn(),
  fetchCommunityByPublicIdMock: vi.fn(),
  communityHeaderMock: vi.fn(),
  communityMemberDirectoryMock: vi.fn(),
  communityTabsMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
}));

vi.mock("@/lib/actions/community.actions", () => ({
  fetchCommunityByPublicId: fetchCommunityByPublicIdMock,
}));

vi.mock("@/components/communities/CommunityHeader", () => ({
  default: communityHeaderMock,
}));

vi.mock("@/components/communities/CommunityMemberDirectory", () => ({
  default: communityMemberDirectoryMock,
}));

vi.mock("@/components/communities/CommunityTabs", () => ({
  default: communityTabsMock,
}));

import CommunityDetailPage from "@/app/(root)/communities/[publicId]/page";

const baseCommunity = {
  publicId: "comm_123",
  name: "TypeScript Devs",
  description: "A place for TypeScript discussions.",
  image: "https://utfs.io/f/ts.png",
  rules: ["Be respectful", "Stay on topic"],
  visibility: "public" as const,
  memberCount: 42,
  ownerId: {
    name: "Alice Doe",
    username: "alice_dev",
    image: "https://img.clerk.com/alice.png",
  },
};

describe("app/(root)/communities/[publicId]/page", () => {
  beforeEach(() => {
    notFoundMock.mockImplementation(() => {
      throw new Error("NEXT_NOT_FOUND");
    });
    communityHeaderMock.mockImplementation(
      ({ community }: { community: { publicId: string; name: string } }) => (
        <header
          data-testid="community-header"
          data-public-id={community.publicId}
        >
          {community.name}
        </header>
      ),
    );
    communityTabsMock.mockImplementation(() => (
      <nav data-testid="community-tabs" />
    ));
    communityMemberDirectoryMock.mockImplementation(
      ({ publicId }: { publicId: string }) => (
        <div
          data-testid="community-member-directory"
          data-public-id={publicId}
        />
      ),
    );
  });

  it.each([
    { success: false, message: "Community not found." },
    { success: true, data: null },
  ])(
    "calls notFound when fetchCommunityByPublicId returns %o",
    async (result) => {
      fetchCommunityByPublicIdMock.mockResolvedValueOnce(result);

      await expect(
        CommunityDetailPage({
          params: Promise.resolve({ publicId: "comm_missing" }),
          searchParams: Promise.resolve({}),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(fetchCommunityByPublicIdMock).toHaveBeenCalledWith("comm_missing");
      expect(notFoundMock).toHaveBeenCalledTimes(1);
      expect(communityHeaderMock).not.toHaveBeenCalled();
    },
  );

  it("renders header and tabs without member directory or about section by default", async () => {
    fetchCommunityByPublicIdMock.mockResolvedValueOnce({
      success: true,
      data: baseCommunity,
    });

    render(
      await CommunityDetailPage({
        params: Promise.resolve({ publicId: "comm_123" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(fetchCommunityByPublicIdMock).toHaveBeenCalledWith("comm_123");
    expect(screen.getByTestId("community-header")).toHaveAttribute(
      "data-public-id",
      "comm_123",
    );
    expect(communityHeaderMock.mock.calls[0][0]).toEqual({
      community: baseCommunity,
    });
    expect(screen.getByTestId("community-tabs")).toBeInTheDocument();
    expect(
      screen.queryByTestId("community-member-directory"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "About this Community" }),
    ).not.toBeInTheDocument();
  });

  it("renders CommunityMemberDirectory when tab is members", async () => {
    fetchCommunityByPublicIdMock.mockResolvedValueOnce({
      success: true,
      data: baseCommunity,
    });

    render(
      await CommunityDetailPage({
        params: Promise.resolve({ publicId: "comm_123" }),
        searchParams: Promise.resolve({ tab: "members" }),
      }),
    );

    expect(screen.getByTestId("community-member-directory")).toHaveAttribute(
      "data-public-id",
      "comm_123",
    );
    expect(communityMemberDirectoryMock.mock.calls[0][0]).toEqual({
      publicId: "comm_123",
    });
    expect(
      screen.queryByRole("heading", { name: "About this Community" }),
    ).not.toBeInTheDocument();
  });

  it("renders description and ordered rules when tab is about", async () => {
    fetchCommunityByPublicIdMock.mockResolvedValueOnce({
      success: true,
      data: baseCommunity,
    });

    render(
      await CommunityDetailPage({
        params: Promise.resolve({ publicId: "comm_123" }),
        searchParams: Promise.resolve({ tab: "about" }),
      }),
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "About this Community" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("A place for TypeScript discussions."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Community Rules" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((el) => el.textContent)).toEqual(
      ["Be respectful", "Stay on topic"],
    );
    expect(
      screen.queryByTestId("community-member-directory"),
    ).not.toBeInTheDocument();
  });

  it("renders fallback copy on the about tab when description and rules are missing", async () => {
    fetchCommunityByPublicIdMock.mockResolvedValueOnce({
      success: true,
      data: {
        ...baseCommunity,
        description: undefined,
        rules: undefined,
      },
    });

    render(
      await CommunityDetailPage({
        params: Promise.resolve({ publicId: "comm_123" }),
        searchParams: Promise.resolve({ tab: "about" }),
      }),
    );

    expect(
      screen.getByText("No description has been added yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No Community rules have been added yet."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});
