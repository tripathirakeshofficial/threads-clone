import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  getUserByClerkIdMock,
  getFeedThreadsMock,
  buildThreadCardDataMock,
  threadComposerMock,
  threadCardMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getFeedThreadsMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
  threadComposerMock: vi.fn(),
  threadCardMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: currentUserMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getFeedThreads: getFeedThreadsMock,
}));

vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

vi.mock("@/components/forms/ThreadComposer", () => ({
  default: threadComposerMock,
}));

vi.mock("@/components/threads/ThreadCard", () => ({
  default: threadCardMock,
}));

import Home from "@/app/(root)/page";

describe("app/(root)/page", () => {
  beforeEach(() => {
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    threadComposerMock.mockImplementation(() => (
      <div data-testid="thread-composer" />
    ));
    threadCardMock.mockImplementation(
      ({ id, text }: { id: string; text?: string }) => (
        <article data-testid="thread-card" data-id={id}>
          {text}
        </article>
      ),
    );
  });

  it("redirects signed-out visitors to /sign-in", async () => {
    currentUserMock.mockResolvedValueOnce(null);

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT:/sign-in");
    expect(redirectMock).toHaveBeenCalledWith("/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects users without a database profile to /onboarding", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT:/onboarding");
    expect(getUserByClerkIdMock).toHaveBeenCalledWith("clerk_1");
    expect(redirectMock).toHaveBeenCalledWith("/onboarding");
    expect(getFeedThreadsMock).not.toHaveBeenCalled();
  });

  it("renders the composer and empty-state copy when there are no threads", async () => {
    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getFeedThreadsMock.mockResolvedValueOnce([]);
    buildThreadCardDataMock.mockResolvedValueOnce([]);

    render(await Home());

    expect(buildThreadCardDataMock).toHaveBeenCalledWith([], "user_1");
    expect(
      screen.getByRole("heading", { level: 1, name: "Home" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("thread-composer")).toBeInTheDocument();
    expect(
      screen.getByText("No threads yet. Be the first to post!"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("thread-card")).not.toBeInTheDocument();
  });

  it("renders transformed feed threads as ThreadCard items", async () => {
    const rawThreads = [{ _id: "t1" }, { _id: "t2" }];
    const cardData = [
      { id: "t1", text: "First thread" },
      { id: "t2", text: "Second thread" },
    ];

    currentUserMock.mockResolvedValueOnce({ id: "clerk_1" });
    getUserByClerkIdMock.mockResolvedValueOnce({ _id: "user_1" });
    getFeedThreadsMock.mockResolvedValueOnce(rawThreads);
    buildThreadCardDataMock.mockResolvedValueOnce(cardData);

    render(await Home());

    expect(getFeedThreadsMock).toHaveBeenCalledTimes(1);
    expect(buildThreadCardDataMock).toHaveBeenCalledWith(rawThreads, "user_1");
    expect(screen.getAllByTestId("thread-card")).toHaveLength(2);
    expect(threadCardMock.mock.calls[0][0]).toEqual(cardData[0]);
    expect(threadCardMock.mock.calls[1][0]).toEqual(cardData[1]);
    expect(
      screen.queryByText("No threads yet. Be the first to post!"),
    ).not.toBeInTheDocument();
  });
});
