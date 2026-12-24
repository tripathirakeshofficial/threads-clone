import { render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  interMock,
  clerkProviderMock,
  toasterMock,
  themeProviderMock,
  darkTheme,
} = vi.hoisted(() => ({
  interMock: vi.fn(),
  clerkProviderMock: vi.fn(),
  toasterMock: vi.fn(),
  themeProviderMock: vi.fn(),
  darkTheme: { name: "dark-theme" },
}));

vi.mock("next/font/google", () => ({
  Inter: interMock,
}));

vi.mock("@clerk/nextjs", () => ({
  ClerkProvider: clerkProviderMock,
}));

vi.mock("@clerk/ui/themes", () => ({
  dark: darkTheme,
}));

vi.mock("@/components/providers/ThemeProvider", () => ({
  default: themeProviderMock,
}));

vi.mock("@/components/ui/sonner", () => ({
  Toaster: toasterMock,
}));

describe("app/layout", () => {
  beforeEach(() => {
    vi.resetModules();
    interMock.mockReturnValue({ className: "font-inter" });
    themeProviderMock.mockImplementation(
      ({ children }: { children: ReactNode }) => (
        <div data-testid="theme-provider">{children}</div>
      ),
    );
    clerkProviderMock.mockImplementation(
      ({ children }: { children: ReactNode }) => (
        <div data-testid="clerk-provider">{children}</div>
      ),
    );
    toasterMock.mockImplementation(({ theme }: { theme: string }) => (
      <div data-testid="toaster" data-theme={theme} />
    ));
  });

  it("exports metadata, loads Inter font, and configures ThemeProvider, ClerkProvider, and Toaster", async () => {
    const { default: RootLayout, metadata } = await import("@/app/layout");

    expect(metadata).toEqual({
      title: "Threads",
      description: "Threads Clone App",
    });
    expect(interMock).toHaveBeenCalledTimes(1);
    expect(interMock).toHaveBeenCalledWith({ subsets: ["latin"] });

    const tree = RootLayout({
      children: <div data-testid="page-content">Hello</div>,
    }) as ReactElement<{
      lang: string;
      suppressHydrationWarning?: boolean;
      children: ReactElement<{
        className: string;
        children: ReactNode;
      }>;
    }>;

    expect(tree.type).toBe("html");
    expect(tree.props.lang).toBe("en");
    expect(tree.props.suppressHydrationWarning).toBe(true);

    const body = tree.props.children;
    expect(body.type).toBe("body");
    expect(body.props.className).toBe("font-inter bg-dark-1 antialiased");

    render(<>{body.props.children}</>);

    expect(screen.getByTestId("theme-provider")).toBeInTheDocument();
    expect(screen.getByTestId("clerk-provider")).toBeInTheDocument();
    expect(screen.getByTestId("page-content")).toHaveTextContent("Hello");
    expect(screen.getByTestId("toaster")).toHaveAttribute("data-theme", "dark");

    expect(clerkProviderMock.mock.calls[0][0]).toMatchObject({
      appearance: {
        theme: darkTheme,
        variables: {
          colorPrimary: "#6C47FF",
          colorBackground: "#202024",
          colorForeground: "#F9FAFB",
          colorMutedForeground: "#A1A1AA",
          colorInput: "#252529",
          colorInputForeground: "#F9FAFB",
          colorBorder: "#3A3A40",
        },
      },
      signInUrl: "/sign-in",
      signUpUrl: "/sign-up",
      signInFallbackRedirectUrl: "/",
      signUpFallbackRedirectUrl: "/",
    });
    expect(toasterMock.mock.calls[0][0]).toEqual({ theme: "dark" });
  });
});
