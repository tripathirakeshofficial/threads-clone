import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { nextThemesProviderMock } = vi.hoisted(() => ({
  nextThemesProviderMock: vi.fn(),
}));

vi.mock("next-themes", () => ({
  ThemeProvider: nextThemesProviderMock,
}));

import ThemeProvider from "@/components/providers/ThemeProvider";

describe("components/providers/ThemeProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nextThemesProviderMock.mockImplementation(
      ({ children }: { children: ReactNode }) => (
        <div data-testid="next-themes-provider">{children}</div>
      ),
    );
  });

  it("configures NextThemesProvider with dark default and renders children", () => {
    render(
      <ThemeProvider>
        <span>App content</span>
      </ThemeProvider>,
    );

    expect(screen.getByTestId("next-themes-provider")).toBeInTheDocument();
    expect(screen.getByText("App content")).toBeInTheDocument();
    expect(nextThemesProviderMock.mock.calls[0][0]).toMatchObject({
      attribute: "class",
      defaultTheme: "dark",
      enableSystem: false,
      disableTransitionOnChange: true,
    });
  });
});
