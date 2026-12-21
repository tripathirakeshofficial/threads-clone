import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import RightSidebar from "@/components/shared/RightSidebar";

describe("components/shared/RightSidebar", () => {
  it("renders the Suggested Communities and Suggested Users headings", () => {
    render(<RightSidebar />);

    expect(
      screen.getByRole("heading", { level: 3, name: "Suggested Communities" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Suggested Users" }),
    ).toBeInTheDocument();
  });
});
