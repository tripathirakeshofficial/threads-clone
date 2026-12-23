import { render, screen } from "@testing-library/react";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getExploreCommunitiesMock = vi.fn();
const getSuggestedUsersMock = vi.fn();
const getTrendingHashtagsMock = vi.fn();

vi.mock("@/database/actions/community-discovery.actions", () => ({
  getExploreCommunities: (...args: unknown[]) =>
    getExploreCommunitiesMock(...args),
}));

vi.mock("@/database/actions/user-search.actions", () => ({
  getSuggestedUsers: (...args: unknown[]) => getSuggestedUsersMock(...args),
}));

vi.mock("@/database/actions/hashtag-search.actions", () => ({
  getTrendingHashtags: (...args: unknown[]) => getTrendingHashtagsMock(...args),
}));

import RightSidebar from "@/components/shared/RightSidebar";

describe("components/shared/RightSidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders headings and empty states when no suggestions exist", async () => {
    getExploreCommunitiesMock.mockResolvedValue({
      communities: [],
      total: 0,
      page: 1,
      limit: 5,
      totalPages: 0,
    });
    getSuggestedUsersMock.mockResolvedValue([]);
    getTrendingHashtagsMock.mockResolvedValue([]);

    const ui = await RightSidebar({ currentUserId: new Types.ObjectId() });
    render(ui);

    expect(
      screen.getByRole("heading", { level: 3, name: "Suggested Communities" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Suggested Users" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Trending Hashtags" }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("No communities to suggest right now."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No users to suggest right now."),
    ).toBeInTheDocument();
    expect(screen.getByText("No trending hashtags yet.")).toBeInTheDocument();
  });

  it("renders community, user, and hashtag links with singular/plural counts and fallback images", async () => {
    const currentUserId = new Types.ObjectId();

    getExploreCommunitiesMock.mockResolvedValue({
      communities: [
        {
          _id: new Types.ObjectId(),
          publicId: "C9zm0nMrBXgFeRwE",
          name: "Indian Cricket",
          image: "https://example.com/cricket.png",
          memberCount: 13,
        },
        {
          _id: new Types.ObjectId(),
          publicId: "solo_comm_1",
          name: "Solo Space",
          image: "",
          memberCount: 1,
        },
      ],
      total: 2,
      page: 1,
      limit: 5,
      totalPages: 1,
    });

    getSuggestedUsersMock.mockResolvedValue([
      {
        _id: new Types.ObjectId(),
        name: "Alice",
        username: "alice",
        image: "https://example.com/alice.png",
      },
      {
        _id: new Types.ObjectId(),
        name: "Bob",
        username: "bob",
        image: "",
      },
    ]);

    getTrendingHashtagsMock.mockResolvedValue([
      { tag: "nextjs", count: 4 },
      { tag: "typescript", count: 2 },
    ]);

    const ui = await RightSidebar({ currentUserId });
    render(ui);

    expect(getExploreCommunitiesMock).toHaveBeenCalledWith(1, 5);
    expect(getSuggestedUsersMock).toHaveBeenCalledWith(currentUserId, 5);
    expect(getTrendingHashtagsMock).toHaveBeenCalledWith(5);

    expect(
      screen.getByRole("link", { name: /Indian Cricket/i }),
    ).toHaveAttribute("href", "/communities/C9zm0nMrBXgFeRwE");
    expect(screen.getByText("13 members")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Solo Space/i })).toHaveAttribute(
      "href",
      "/communities/solo_comm_1",
    );
    expect(screen.getByText("1 member")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Alice/i })).toHaveAttribute(
      "href",
      "/@alice",
    );
    expect(screen.getByRole("link", { name: /Bob/i })).toHaveAttribute(
      "href",
      "/@bob",
    );

    expect(screen.getByRole("link", { name: /#nextjs/i })).toHaveAttribute(
      "href",
      "/search?q=%23nextjs&tab=threads",
    );
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});
