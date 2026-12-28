// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("renders initial interaction control values", () => {
    render(
      <InteractionControlsCard
        initialAllowMentions="following"
        initialDefaultReplyAudience="mentioned"
        initialHideCounts={true}
      />,
    );

    const [mentionFollowing] = screen.getAllByDisplayValue("following");
    expect(mentionFollowing).toBeChecked();

    const replyMentioned = screen.getByDisplayValue("mentioned");
    expect(replyMentioned).toBeChecked();

    const toggleSwitch = screen.getByRole("switch", {
      name: /toggle hide interaction counts/i,
    });
    expect(toggleSwitch).toHaveAttribute("aria-checked", "true");
  });

  it("updates allowMentions on success and shows status feedback", async () => {
    updateInteractionControlsActionMock.mockResolvedValueOnce({
      success: true,
      data: {
        allowMentions: "none",
        defaultReplyAudience: "everyone",
        hideCounts: false,
      },
      message: "Interaction settings updated.",
    });

    render(
      <InteractionControlsCard
        initialAllowMentions="everyone"
        initialDefaultReplyAudience="everyone"
        initialHideCounts={false}
      />,
    );

    const noOneRadio = screen.getByLabelText(/no one/i);
    fireEvent.click(noOneRadio);

    await waitFor(() => {
      expect(updateInteractionControlsActionMock).toHaveBeenCalledWith({
        allowMentions: "none",
      });
    });

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Interaction settings updated.",
      );
    });
    expect(noOneRadio).toBeChecked();
  });

  it("reverts allowMentions and shows alert feedback on failure", async () => {
    updateInteractionControlsActionMock.mockResolvedValueOnce({
      success: false,
      message: "Unable to update interaction settings right now.",
    });

    render(
      <InteractionControlsCard
        initialAllowMentions="everyone"
        initialDefaultReplyAudience="everyone"
        initialHideCounts={false}
      />,
    );

    const noOneRadio = screen.getByLabelText(/no one/i);
    fireEvent.click(noOneRadio);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Unable to update interaction settings right now.",
      );
    });

    expect(noOneRadio).not.toBeChecked();
  });

  it("updates defaultReplyAudience on success and reverts on failure", async () => {
    updateInteractionControlsActionMock
      .mockResolvedValueOnce({
        success: true,
        data: {
          allowMentions: "everyone",
          defaultReplyAudience: "mentioned",
          hideCounts: false,
        },
        message: "Interaction settings updated.",
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Reply audience update failed.",
      });

    render(
      <InteractionControlsCard
        initialAllowMentions="everyone"
        initialDefaultReplyAudience="everyone"
        initialHideCounts={false}
      />,
    );

    const mentionedRadio = screen.getByLabelText(/mentioned only/i);
    fireEvent.click(mentionedRadio);

    await waitFor(() => {
      expect(updateInteractionControlsActionMock).toHaveBeenCalledWith({
        defaultReplyAudience: "mentioned",
      });
    });
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Interaction settings updated.",
      );
    });
    expect(mentionedRadio).toBeChecked();

    const replyRadios = screen.getAllByLabelText(/everyone/i);
    const replyEveryoneRadio = replyRadios[1];

    await waitFor(() => {
      expect(replyEveryoneRadio).not.toBeDisabled();
    });

    fireEvent.click(replyEveryoneRadio);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Reply audience update failed.",
      );
    });
    expect(mentionedRadio).toBeChecked();
  });

  it("toggles hideCounts on success and reverts on failure", async () => {
    updateInteractionControlsActionMock
      .mockResolvedValueOnce({
        success: true,
        data: {
          allowMentions: "everyone",
          defaultReplyAudience: "everyone",
          hideCounts: true,
        },
        message: "Interaction settings updated.",
      })
      .mockResolvedValueOnce({
        success: false,
        message: "Toggle failed.",
      });

    render(
      <InteractionControlsCard
        initialAllowMentions="everyone"
        initialDefaultReplyAudience="everyone"
        initialHideCounts={false}
      />,
    );

    const toggleSwitch = screen.getByRole("switch", {
      name: /toggle hide interaction counts/i,
    });

    fireEvent.click(toggleSwitch);

    await waitFor(() => {
      expect(updateInteractionControlsActionMock).toHaveBeenCalledWith({
        hideCounts: true,
      });
    });
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Interaction settings updated.",
      );
    });
    expect(toggleSwitch).toHaveAttribute("aria-checked", "true");

    await waitFor(() => {
      expect(toggleSwitch).not.toBeDisabled();
    });

    fireEvent.click(toggleSwitch);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Toggle failed.");
    });
    expect(toggleSwitch).toHaveAttribute("aria-checked", "true");
  });

  it("does not trigger an action when re-selecting the already selected option", () => {
    render(
      <InteractionControlsCard
        initialAllowMentions="none"
        initialDefaultReplyAudience="mentioned"
        initialHideCounts={false}
      />,
    );

    fireEvent.click(screen.getByLabelText(/no one/i));
    fireEvent.click(screen.getByLabelText(/mentioned only/i));

    expect(updateInteractionControlsActionMock).not.toHaveBeenCalled();
  });
});
