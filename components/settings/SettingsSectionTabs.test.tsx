import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({
    href,
    scroll: _scroll,
    children,
    ...props
  }: {
    href: string;
    scroll?: boolean;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import SettingsSectionTabs from "@/components/settings/SettingsSectionTabs";

describe("components/settings/SettingsSectionTabs", () => {
  it("renders all section tabs with expected hrefs and marks privacy as active", () => {
    render(<SettingsSectionTabs activeSection="privacy" />);

    expect(
      screen.getByRole("navigation", { name: "Settings sections" }),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute(
      "href",
      "/settings?section=notifications",
    );
    expect(
      screen.getByRole("link", { name: "Notifications" }),
    ).not.toHaveAttribute("aria-current");

    expect(screen.getByRole("link", { name: "Content" })).toHaveAttribute(
      "href",
      "/settings?section=content",
    );
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute(
      "href",
      "/settings?section=account",
    );
    expect(screen.getByRole("link", { name: "Appearance" })).toHaveAttribute(
      "href",
      "/settings?section=appearance",
    );
  });

  it("marks the requested non-privacy section as active", () => {
    render(<SettingsSectionTabs activeSection="appearance" />);

    expect(screen.getByRole("link", { name: "Appearance" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Privacy" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
