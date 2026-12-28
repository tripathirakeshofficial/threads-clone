import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createThreadModalMock } = vi.hoisted(() => ({
  createThreadModalMock: vi.fn(),
}));

vi.mock("@/components/shared/CreateThreadModal", () => ({
  default: createThreadModalMock,
}));

import HomeComposerTrigger from "@/components/threads/HomeComposerTrigger";

describe("components/threads/HomeComposerTrigger", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createThreadModalMock.mockImplementation(
      ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
        isOpen ? (
          <div data-testid="create-thread-modal">
            <button type="button" onClick={onClose}>
              Close modal
            </button>
          </div>
        ) : null,
    );
  });

  it("renders avatar, username, and prompt, and opens/closes CreateThreadModal", () => {
    const joinedCommunities = [
      { id: "c1", publicId: "devs", name: "Developers" },
    ];

    render(
      <HomeComposerTrigger
        authorId="user_1"
        authorUsername="alice_dev"
        authorImage="https://img.clerk.com/alice.png"
        joinedCommunities={joinedCommunities}
      />,
    );

    expect(screen.getByText("@alice_dev")).toBeInTheDocument();
    expect(screen.getByText("What's new?")).toBeInTheDocument();
    expect(screen.getByAltText("alice_dev")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );
    expect(screen.queryByTestId("create-thread-modal")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Start a thread" }));

    expect(screen.getByTestId("create-thread-modal")).toBeInTheDocument();
    expect(createThreadModalMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isOpen: true,
        authorId: "user_1",
        authorUsername: "alice_dev",
        authorImage: "https://img.clerk.com/alice.png",
        joinedCommunities,
      }),
      undefined,
    );

    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(screen.queryByTestId("create-thread-modal")).not.toBeInTheDocument();
  });

  it("falls back to default profile avatar when authorImage is empty", () => {
    render(
      <HomeComposerTrigger
        authorId="user_1"
        authorUsername="alice_dev"
        authorImage=""
      />,
    );

    expect(screen.getByAltText("alice_dev")).toHaveAttribute(
      "src",
      "/assets/profile.svg",
    );
  });
});
