import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useThemeMock, setThemeMock } = vi.hoisted(() => ({
  useThemeMock: vi.fn(),
  setThemeMock: vi.fn(),
}));

vi.mock("next-themes", () => ({
  useTheme: useThemeMock,
}));

import AppearanceSettingsCard from "@/components/settings/AppearanceSettingsCard";

describe("components/settings/AppearanceSettingsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders checked switch in dark mode and toggles to light mode", () => {
    useThemeMock.mockReturnValue({
      resolvedTheme: "dark",
      setTheme: setThemeMock,
    });

    render(<AppearanceSettingsCard />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Dark theme" }),
    ).toBeInTheDocument();

    const toggle = screen.getByRole("switch", { name: "Toggle dark theme" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(toggle).toBeEnabled();

    fireEvent.click(toggle);

    expect(setThemeMock).toHaveBeenCalledTimes(1);
    expect(setThemeMock).toHaveBeenCalledWith("light");
  });

  it("renders unchecked switch in light mode and toggles to dark mode", () => {
    useThemeMock.mockReturnValue({
      resolvedTheme: "light",
      setTheme: setThemeMock,
    });

    render(<AppearanceSettingsCard />);

    const toggle = screen.getByRole("switch", { name: "Toggle dark theme" });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    fireEvent.click(toggle);

    expect(setThemeMock).toHaveBeenCalledTimes(1);
    expect(setThemeMock).toHaveBeenCalledWith("dark");
  });
});
