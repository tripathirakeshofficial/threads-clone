import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateInteractionControlsActionMock } = vi.hoisted(() => ({
  updateInteractionControlsActionMock: vi.fn(),
}));

vi.mock("@/lib/actions/settings.actions", () => ({
  updateInteractionControlsAction: updateInteractionControlsActionMock,
}));

import InteractionControlsCard from "@/components/settings/InteractionControlsCard";

describe("components/settings/InteractionControlsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const defaultProps = {
    initialAllowMentions: "everyone" as const,
    initialDefaultReplyAudience: "everyone" as const,
    initialHideLikeCounts: false,
  };

  it("renders initial interaction control values", () => {
    render(<InteractionControlsCard {...defaultProps} />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Interactions" }),
    ).toBeInTheDocument();

    const mentionsGroup = screen.getByRole("group", {
      name: "Who can @mention you",
    });
    expect(
      within(mentionsGroup).getByRole("radio", { name: /everyone/i }),
    ).toBeChecked();

    const replyGroup = screen.getByRole("group", {
      name: "Default reply audience",
    });
    expect(
      within(replyGroup).getByRole("radio", { name: /everyone/i }),
    ).toBeChecked();

    expect(
      screen.getByRole("switch", { name: "Toggle hide like counts" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("updates allowMentions on success and shows status feedback", async () => {
    updateInteractionControlsActionMock.mockResolvedValueOnce({
      success: true,
      data: {
        allowMentions: "following",
        defaultReplyAudience: "everyone",
        hideLikeCounts: false,
      },
      message: "Interaction settings updated.",
    });

    render(<InteractionControlsCard {...defaultProps} />);

    const mentionsGroup = screen.getByRole("group", {
      name: "Who can @mention you",
    });
    const followingRadio = within(mentionsGroup).getByRole("radio", {
      name: /profiles you follow/i,
    });

    fireEvent.click(followingRadio);

    await waitFor(() => {
      expect(updateInteractionControlsActionMock).toHaveBeenCalledWith({
        allowMentions: "following",
      });
    });

    expect(followingRadio).toBeChecked();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Interaction settings updated.",
    );
  });

  it("reverts allowMentions and shows alert feedback on failure", async () => {
    updateInteractionControlsActionMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to update interaction settings right now.",
    });

    render(<InteractionControlsCard {...defaultProps} />);

    const mentionsGroup = screen.getByRole("group", {
      name: "Who can @mention you",
    });
    const everyoneRadio = within(mentionsGroup).getByRole("radio", {
      name: /everyone/i,
    });
    const noOneRadio = within(mentionsGroup).getByRole("radio", {
      name: /no one/i,
    });

    fireEvent.click(noOneRadio);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Unable to update interaction settings right now.",
      );
    });

    expect(everyoneRadio).toBeChecked();
    expect(noOneRadio).not.toBeChecked();
  });

  it("updates defaultReplyAudience on success and reverts on failure", async () => {
    updateInteractionControlsActionMock
      .mockResolvedValueOnce({
        success: true,
        data: {
          allowMentions: "everyone",
          defaultReplyAudience: "mentioned",
          hideLikeCounts: false,
        },
        message: "Interaction settings updated.",
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Save failed.",
      });

    render(<InteractionControlsCard {...defaultProps} />);

    const replyGroup = screen.getByRole("group", {
      name: "Default reply audience",
    });
    const mentionedRadio = within(replyGroup).getByRole("radio", {
      name: /mentioned only/i,
    });
    const followingRadio = within(replyGroup).getByRole("radio", {
      name: /profiles you follow/i,
    });

    fireEvent.click(mentionedRadio);

    await waitFor(() => {
      expect(updateInteractionControlsActionMock).toHaveBeenCalledWith({
        defaultReplyAudience: "mentioned",
      });
    });
    expect(mentionedRadio).toBeChecked();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Interaction settings updated.",
    );

    fireEvent.click(followingRadio);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Save failed.");
    });
    expect(mentionedRadio).toBeChecked();
    expect(followingRadio).not.toBeChecked();
  });

  it("toggles hideLikeCounts on success and reverts on failure", async () => {
    updateInteractionControlsActionMock
      .mockResolvedValueOnce({
        success: true,
        data: {
          allowMentions: "everyone",
          defaultReplyAudience: "everyone",
          hideLikeCounts: true,
        },
        message: "Interaction settings updated.",
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Toggle failed.",
      });

    render(<InteractionControlsCard {...defaultProps} />);

    const toggleSwitch = screen.getByRole("switch", {
      name: "Toggle hide like counts",
    });

    fireEvent.click(toggleSwitch);

    await waitFor(() => {
      expect(updateInteractionControlsActionMock).toHaveBeenCalledWith({
        hideLikeCounts: true,
      });
    });
    expect(toggleSwitch).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Interaction settings updated.",
    );

    fireEvent.click(toggleSwitch);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Toggle failed.");
    });
    expect(toggleSwitch).toHaveAttribute("aria-checked", "true");
  });

  it("does not trigger an action when re-selecting the already selected option", () => {
    render(<InteractionControlsCard {...defaultProps} />);

    const mentionsGroup = screen.getByRole("group", {
      name: "Who can @mention you",
    });
    const everyoneMentionRadio = within(mentionsGroup).getByRole("radio", {
      name: /everyone/i,
    });
    fireEvent.click(everyoneMentionRadio);
    fireEvent.change(everyoneMentionRadio, { target: { value: "everyone" } });

    const replyGroup = screen.getByRole("group", {
      name: "Default reply audience",
    });
    const everyoneReplyRadio = within(replyGroup).getByRole("radio", {
      name: /everyone/i,
    });
    fireEvent.click(everyoneReplyRadio);
    fireEvent.change(everyoneReplyRadio, { target: { value: "everyone" } });

    expect(updateInteractionControlsActionMock).not.toHaveBeenCalled();
  });
});
