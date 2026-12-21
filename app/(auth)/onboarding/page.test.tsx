import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  currentUserMock,
  redirectMock,
  getUserByClerkIdMock,
  accountProfileMock,
} = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  redirectMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  accountProfileMock: vi.fn(),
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

vi.mock("@/components/forms/AccountProfile", () => ({
  default: accountProfileMock,
}));

import Page from "@/app/(auth)/onboarding/page";

describe("app/(auth)/onboarding/page", () => {
  beforeEach(() => {
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    accountProfileMock.mockImplementation(
      ({ btnTitle }: { btnTitle: string }) => (
        <div data-testid="account-profile">{btnTitle}</div>
      ),
    );
  });

  it("redirects unauthenticated visitors to /sign-in", async () => {
    currentUserMock.mockResolvedValueOnce(null);

    await expect(Page()).rejects.toThrow("NEXT_REDIRECT:/sign-in");
    expect(redirectMock).toHaveBeenCalledWith("/sign-in");
    expect(getUserByClerkIdMock).not.toHaveBeenCalled();
  });

  it("redirects users who already have a database profile to /", async () => {
    currentUserMock.mockResolvedValueOnce({
      id: "user_123",
      username: "alice",
      firstName: "Alice",
      imageUrl: "https://img.clerk.com/alice.png",
    });
    getUserByClerkIdMock.mockResolvedValueOnce({
      _id: "db_1",
      username: "alice",
    });

    await expect(Page()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(getUserByClerkIdMock).toHaveBeenCalledWith("user_123");
    expect(redirectMock).toHaveBeenCalledWith("/");
    expect(accountProfileMock).not.toHaveBeenCalled();
  });

  it("renders onboarding copy and AccountProfile with Clerk user data", async () => {
    currentUserMock.mockResolvedValueOnce({
      id: "user_123",
      username: "alice",
      firstName: "Alice",
      imageUrl: "https://img.clerk.com/alice.png",
    });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    render(await Page());

    expect(
      screen.getByRole("heading", { level: 1, name: "Onboarding" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Complete your profile now to use Threads"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("account-profile")).toHaveTextContent("Continue");
    expect(accountProfileMock.mock.calls[0][0]).toEqual({
      user: {
        id: "user_123",
        username: "alice",
        name: "Alice",
        bio: "",
        image: "https://img.clerk.com/alice.png",
      },
      btnTitle: "Continue",
    });
  });

  it("falls back username and name to empty strings when missing on Clerk user", async () => {
    currentUserMock.mockResolvedValueOnce({
      id: "user_456",
      username: null,
      firstName: null,
      imageUrl: "https://img.clerk.com/default.png",
    });
    getUserByClerkIdMock.mockResolvedValueOnce(null);

    render(await Page());

    expect(accountProfileMock.mock.calls[0][0]).toEqual({
      user: {
        id: "user_456",
        username: "",
        name: "",
        bio: "",
        image: "https://img.clerk.com/default.png",
      },
      btnTitle: "Continue",
    });
  });
});
