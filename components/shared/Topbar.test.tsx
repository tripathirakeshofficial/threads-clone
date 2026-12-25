import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authState } = vi.hoisted(() => ({
  authState: { signedIn: false },
}));

vi.mock("@clerk/nextjs", () => ({
  Show: ({
    when,
    children,
  }: {
    when: "signed-in" | "signed-out";
    children: React.ReactNode;
  }) => {
    const shouldRender =
      (when === "signed-in" && authState.signedIn) ||
      (when === "signed-out" && !authState.signedIn);
    return shouldRender ? <>{children}</> : null;
  },
  SignInButton: ({
    mode,
    children,
  }: {
    mode?: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="sign-in-button" data-mode={mode}>
      {children}
    </div>
  ),
  SignUpButton: ({
    mode,
    children,
  }: {
    mode?: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="sign-up-button" data-mode={mode}>
      {children}
    </div>
  ),
  SignOutButton: ({
    children,
    redirectUrl,
  }: {
    children: React.ReactNode;
    redirectUrl?: string;
  }) => (
    <div data-testid="sign-out-button" data-redirect-url={redirectUrl}>
      {children}
    </div>
  ),
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    ...props
  }: {
    src: string;
    alt: string;
    [key: string]: unknown;
  }) => <img src={src} alt={alt} {...props} />,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/search/SearchAutocomplete", () => ({
  default: () => <div data-testid="search-autocomplete" />,
}));

import Topbar from "@/components/shared/Topbar";

describe("components/shared/Topbar", () => {
  beforeEach(() => {
    authState.signedIn = false;
  });

  it("renders the brand link, search autocomplete, and auth buttons when signed out", () => {
    render(<Topbar />);

    const homeLink = screen.getByRole("link", { name: /threads/i });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(screen.getByAltText("logo")).toHaveAttribute(
      "src",
      "/assets/logo.svg",
    );
    expect(screen.getByTestId("search-autocomplete")).toBeInTheDocument();

    expect(screen.getByTestId("sign-in-button")).toHaveAttribute(
      "data-mode",
      "modal",
    );
    expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    expect(screen.getByTestId("sign-up-button")).toHaveAttribute(
      "data-mode",
      "modal",
    );
    expect(screen.getByRole("button", { name: "Sign Up" })).toBeInTheDocument();

    expect(screen.queryByTestId("sign-out-button")).not.toBeInTheDocument();
  });

  it("renders the sign-out button with redirectUrl and hides sign-in/sign-up when signed in", () => {
    authState.signedIn = true;

    render(<Topbar />);

    const signOut = screen.getByTestId("sign-out-button");
    expect(signOut).toBeInTheDocument();
    expect(signOut).toHaveAttribute("data-redirect-url", "/sign-in");
    expect(screen.getByAltText("logout")).toHaveAttribute(
      "src",
      "/assets/logout.svg",
    );
    expect(
      screen.queryByRole("button", { name: "Sign In" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign Up" }),
    ).not.toBeInTheDocument();
  });
});
