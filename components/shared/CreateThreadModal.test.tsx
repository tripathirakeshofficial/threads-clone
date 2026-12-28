import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { threadComposerMock } = vi.hoisted(() => ({
  threadComposerMock: vi.fn(),
}));

vi.mock("@/components/forms/ThreadComposer", () => ({
  default: threadComposerMock,
}));

import CreateThreadModal, {
  type JoinedCommunityOption,
} from "@/components/shared/CreateThreadModal";

const baseProps = {
  isOpen: true,
  onClose: vi.fn(),
  authorId: "user_1",
  authorUsername: "alice_dev",
  authorImage: "https://img.clerk.com/alice.png",
};

describe("components/shared/CreateThreadModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    threadComposerMock.mockImplementation(
      ({ onSuccess }: { onSuccess?: () => void }) => (
        <div data-testid="thread-composer">
          <button type="button" onClick={onSuccess}>
            Mock Post
          </button>
        </div>
      ),
    );
  });

  it("renders nothing when isOpen is false", () => {
    render(<CreateThreadModal {...baseProps} isOpen={false} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(threadComposerMock).not.toHaveBeenCalled();
  });

  it("portals into document.body and renders author info and ThreadComposer", () => {
    const joinedCommunities: JoinedCommunityOption[] = [
      { id: "c1", publicId: "devs", name: "Developers" },
    ];

    render(
      <CreateThreadModal
        {...baseProps}
        joinedCommunities={joinedCommunities}
        defaultCommunityId="c1"
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "New thread" });
    expect(dialog).toBeInTheDocument();
    expect(dialog.parentElement).toBe(document.body);
    expect(
      screen.getByRole("heading", { level: 2, name: "New thread" }),
    ).toBeInTheDocument();
    expect(screen.getByText("@alice_dev")).toBeInTheDocument();
    expect(screen.getByAltText("alice_dev")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );
    expect(screen.getByTestId("thread-composer")).toBeInTheDocument();

    expect(threadComposerMock.mock.calls[0][0]).toEqual({
      communityId: "c1",
      joinedCommunities,
      onSuccess: baseProps.onClose,
    });
  });

  it("defaults joinedCommunities to [] and communityId to undefined when omitted", () => {
    render(<CreateThreadModal {...baseProps} />);

    expect(threadComposerMock.mock.calls[0][0]).toEqual({
      communityId: undefined,
      joinedCommunities: [],
      onSuccess: baseProps.onClose,
    });
  });

  it("closes via close button, backdrop click, Escape key, and ThreadComposer onSuccess", () => {
    const onClose = vi.fn();
    render(<CreateThreadModal {...baseProps} onClose={onClose} />);

    // Close button
    fireEvent.click(screen.getByRole("button", { name: "Close composer" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Clicking inside the dialog card should NOT close it
    fireEvent.click(screen.getByText("@alice_dev"));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Clicking the backdrop directly should close it
    fireEvent.click(screen.getByRole("dialog", { name: "New thread" }));
    expect(onClose).toHaveBeenCalledTimes(2);

    // Non-Escape key should NOT close it
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(2);

    // Escape key should close it
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);

    // ThreadComposer onSuccess triggers onClose
    fireEvent.click(screen.getByRole("button", { name: "Mock Post" }));
    expect(onClose).toHaveBeenCalledTimes(4);
  });
});
