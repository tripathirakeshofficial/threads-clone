import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@clerk/nextjs", () => ({
  SignIn: () => <div data-testid="clerk-sign-in" />,
}));

import Page from "@/app/(auth)/sign-in/[[...sign-in]]/page";

describe("app/(auth)/sign-in/[[...sign-in]]/page", () => {
  it("renders Clerk SignIn inside a centered layout container", () => {
    render(<Page />);

    const signIn = screen.getByTestId("clerk-sign-in");
    expect(signIn).toBeInTheDocument();
    expect(signIn.parentElement).toHaveClass(
      "flex",
      "min-h-screen",
      "items-center",
      "justify-center",
      "px-4",
    );
  });
});
