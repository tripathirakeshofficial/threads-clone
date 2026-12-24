import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useThemeMock, setThemeMock } = vi.hoisted(() => ({
  useThemeMock: vi.fn(),
  setThemeMock: vi.fn(),
}));

vi.mock("next-themes", () => ({
  useTheme: useThemeMock,
}));

import ThemeToggleButton from "@/components/shared/ThemeToggleButton";

describe("components/shared/ThemeToggleButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders light-theme toggle when dark theme is active and switches to light on click", () => {
    useThemeMock.mockReturnValue({
      resolvedTheme: "dark",
      setTheme: setThemeMock,
    });

    render(<ThemeToggleButton />);

    const button = screen.getByRole("button", {
      name: "Switch to light theme",
    });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("title", "Switch to light theme");

    fireEvent.click(button);

    expect(setThemeMock).toHaveBeenCalledTimes(1);
    expect(setThemeMock).toHaveBeenCalledWith("light");
  });

  it("renders dark-theme toggle when light theme is active and switches to dark on click", () => {
    useThemeMock.mockReturnValue({
      resolvedTheme: "light",
      setTheme: setThemeMock,
    });

    render(<ThemeToggleButton />);

    const button = screen.getByRole("button", {
      name: "Switch to dark theme",
    });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("title", "Switch to dark theme");

    fireEvent.click(button);

    expect(setThemeMock).toHaveBeenCalledTimes(1);
    expect(setThemeMock).toHaveBeenCalledWith("dark");
  });
});
