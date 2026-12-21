import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SearchPagination from "@/components/search/SearchPagination";

describe("components/search/SearchPagination", () => {
  const defaultProps = {
    currentPage: 2,
    totalPages: 4,
    isLoading: false,
    onPageChange: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([1, 0, -2])("renders nothing when totalPages is %i", (totalPages) => {
    const { container } = render(
      <SearchPagination
        {...defaultProps}
        currentPage={1}
        totalPages={totalPages}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("renders page indicator and enables both buttons on a middle page", () => {
    render(<SearchPagination {...defaultProps} />);

    expect(screen.getByText("Page 2 of 4")).toBeInTheDocument();

    const prevButton = screen.getByRole("button", { name: "Previous" });
    const nextButton = screen.getByRole("button", { name: "Next" });

    expect(prevButton).toHaveAttribute("type", "button");
    expect(prevButton).toBeEnabled();
    expect(nextButton).toHaveAttribute("type", "button");
    expect(nextButton).toBeEnabled();
  });

  it("disables Previous on or below the first page while keeping Next enabled", () => {
    const { rerender } = render(
      <SearchPagination {...defaultProps} currentPage={1} totalPages={3} />,
    );

    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    rerender(
      <SearchPagination {...defaultProps} currentPage={0} totalPages={3} />,
    );

    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("disables Next on or above the last page while keeping Previous enabled", () => {
    const { rerender } = render(
      <SearchPagination {...defaultProps} currentPage={3} totalPages={3} />,
    );

    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    rerender(
      <SearchPagination {...defaultProps} currentPage={4} totalPages={3} />,
    );

    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("disables both buttons and blocks page changes while loading", () => {
    render(<SearchPagination {...defaultProps} isLoading />);

    const prevButton = screen.getByRole("button", { name: "Previous" });
    const nextButton = screen.getByRole("button", { name: "Next" });

    expect(prevButton).toBeDisabled();
    expect(nextButton).toBeDisabled();

    fireEvent.click(prevButton);
    fireEvent.click(nextButton);
    expect(defaultProps.onPageChange).not.toHaveBeenCalled();
  });

  it("calls onPageChange with the previous and next page numbers when clicked", () => {
    render(
      <SearchPagination {...defaultProps} currentPage={2} totalPages={4} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(defaultProps.onPageChange).toHaveBeenNthCalledWith(1, 1);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(defaultProps.onPageChange).toHaveBeenNthCalledWith(2, 3);
  });
});
