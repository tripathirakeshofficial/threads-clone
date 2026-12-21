import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { notFoundMock, threadDetailsMock } = vi.hoisted(() => ({
  notFoundMock: vi.fn(),
  threadDetailsMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
}));

vi.mock("@/components/threads/ThreadDetails", () => ({
  default: threadDetailsMock,
}));

import ThreadPage from "@/app/(root)/profile/[username]/thread/[publicId]/page";

describe("app/(root)/profile/[username]/thread/[publicId]/page", () => {
  beforeEach(() => {
    notFoundMock.mockImplementation(() => {
      throw new Error("NEXT_NOT_FOUND");
    });
    threadDetailsMock.mockImplementation(
      ({ username, publicId }: { username: string; publicId: string }) => (
        <div
          data-testid="thread-details"
          data-username={username}
          data-public-id={publicId}
        />
      ),
    );
  });

  it.each(["@alice_dev", "ab", "a".repeat(31), "alice-dev", "alice.dev"])(
    "calls notFound for invalid username param %s",
    async (username) => {
      await expect(
        ThreadPage({
          params: Promise.resolve({ username, publicId: "th_123" }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFoundMock).toHaveBeenCalledTimes(1);
      expect(threadDetailsMock).not.toHaveBeenCalled();
    },
  );

  it("renders ThreadDetails with valid username and publicId", async () => {
    render(
      await ThreadPage({
        params: Promise.resolve({ username: "Alice_Dev", publicId: "th_123" }),
      }),
    );

    const details = screen.getByTestId("thread-details");
    expect(details).toHaveAttribute("data-username", "Alice_Dev");
    expect(details).toHaveAttribute("data-public-id", "th_123");
    expect(threadDetailsMock.mock.calls[0][0]).toEqual({
      username: "Alice_Dev",
      publicId: "th_123",
    });
  });

  it.each(["abc", "a".repeat(30)])(
    "accepts boundary-length username %s",
    async (username) => {
      render(
        await ThreadPage({
          params: Promise.resolve({ username, publicId: "th_bound" }),
        }),
      );

      expect(threadDetailsMock.mock.calls[0][0]).toEqual({
        username,
        publicId: "th_bound",
      });
    },
  );
});
