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
    expect(screen.queryByText("Coming soon")).not.toBeInTheDocument();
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

  it("renders the Coming soon fallback when children are omitted", () => {
    render(<RightSidebarSection title="Suggested Users" />);

    expect(
      screen.getByRole("heading", { level: 3, name: "Suggested Users" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
  });

  it("renders the Coming soon fallback when children are null or undefined", () => {
    const { rerender } = render(
      <RightSidebarSection title="Empty Section">{null}</RightSidebarSection>,
    );
    expect(screen.getByText("Coming soon")).toBeInTheDocument();

    rerender(
      <RightSidebarSection title="Empty Section">
        {undefined}
      </RightSidebarSection>,
    );
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
  });
});
