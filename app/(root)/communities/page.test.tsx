import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { communityHubMock } = vi.hoisted(() => ({
  communityHubMock: vi.fn(),
}));

vi.mock("@/components/communities/CommunityHub", () => ({
  default: communityHubMock,
}));

import CommunitiesPage from "@/app/(root)/communities/page";

describe("app/(root)/communities/page", () => {
  beforeEach(() => {
    communityHubMock.mockImplementation(
      ({ initialTab }: { initialTab: string }) => (
        <div data-testid="community-hub" data-initial-tab={initialTab} />
      ),
    );
  });

  it("renders CommunityHub with the explore tab selected initially", () => {
    render(<CommunitiesPage />);

    expect(screen.getByTestId("community-hub")).toHaveAttribute(
      "data-initial-tab",
      "explore",
    );
    expect(communityHubMock.mock.calls[0][0]).toEqual({
      initialTab: "explore",
    });
  });
});
