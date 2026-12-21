import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@clerk/nextjs", () => ({
  SignUp: () => <div data-testid="clerk-sign-up" />,
}));

import Page from "@/app/(auth)/sign-up/[[...sign-up]]/page";

describe("app/(auth)/sign-up/[[...sign-up]]/page", () => {
  it("renders Clerk SignUp inside a centered layout container", () => {
    render(<Page />);

    const signUp = screen.getByTestId("clerk-sign-up");
    expect(signUp).toBeInTheDocument();
    expect(signUp.parentElement).toHaveClass(
      "flex",
      "min-h-screen",
      "items-center",
      "justify-center",
      "px-4",
    );
  });
});
