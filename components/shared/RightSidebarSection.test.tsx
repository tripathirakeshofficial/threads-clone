import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import RightSidebarSection from "@/components/shared/RightSidebarSection";

describe("components/shared/RightSidebarSection", () => {
  it("renders the title and children with default styling", () => {
    render(
      <RightSidebarSection title="Suggested Communities">
        <p>Community item</p>
      </RightSidebarSection>,
    );

    const heading = screen.getByRole("heading", {
      level: 3,
      name: "Suggested Communities",
    });
    expect(heading).toBeInTheDocument();
    expect(screen.getByText("Community item")).toBeInTheDocument();
  });

  it("renders multiple child elements inside the section", () => {
    render(
      <RightSidebarSection title="Trending Hashtags">
        <span>#nextjs</span>
        <span>#typescript</span>
      </RightSidebarSection>,
    );

    expect(
      screen.getByRole("heading", { level: 3, name: "Trending Hashtags" }),
    ).toBeInTheDocument();
    expect(screen.getByText("#nextjs")).toBeInTheDocument();
    expect(screen.getByText("#typescript")).toBeInTheDocument();
  });
});
