import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { communityFormMock } = vi.hoisted(() => ({
  communityFormMock: vi.fn(),
}));

vi.mock("@/components/forms/CommunityForm", () => ({
  default: communityFormMock,
}));

import CreateCommunityPage from "@/app/(root)/communities/create/page";

describe("app/(root)/communities/create/page", () => {
  beforeEach(() => {
    communityFormMock.mockImplementation(() => (
      <div data-testid="community-form" />
    ));
  });

  it("renders the heading, subtitle, and CommunityForm", () => {
    render(<CreateCommunityPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Create Community" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Build a space where people with shared interests can connect.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("community-form")).toBeInTheDocument();
    expect(communityFormMock.mock.calls[0][0]).toEqual({});
  });
});
