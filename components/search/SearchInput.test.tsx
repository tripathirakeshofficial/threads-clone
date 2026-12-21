import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SearchInput from "@/components/search/SearchInput";

describe("components/search/SearchInput", () => {
  const defaultProps = {
    value: "",
    minLength: 2,
    maxLength: 100,
    onChange: vi.fn(),
    onSubmit: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the labeled search input with attributes and minLength helper text", () => {
    render(
      <SearchInput
        {...defaultProps}
        value="next"
        minLength={3}
        maxLength={50}
      />,
    );

    const input = screen.getByRole("searchbox", { name: "Search" });
    expect(input).toHaveAttribute("id", "unified-search");
    expect(input).toHaveAttribute("type", "search");
    expect(input).toHaveValue("next");
    expect(input).toHaveAttribute(
      "placeholder",
      "Search people, usernames or threads...",
    );
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(input).toHaveAttribute("maxlength", "50");

    expect(
      screen.getByText("Enter at least 3 characters to search."),
    ).toBeInTheDocument();
  });

  it("forwards raw input changes to onChange", () => {
    render(<SearchInput {...defaultProps} />);

    const input = screen.getByRole("searchbox", { name: "Search" });
    fireEvent.change(input, { target: { value: "  alice  " } });

    expect(defaultProps.onChange).toHaveBeenCalledTimes(1);
    expect(defaultProps.onChange).toHaveBeenCalledWith("  alice  ");
  });

  it("prevents default submit and skips onSubmit when trimmed value is shorter than minLength", () => {
    const { container } = render(
      <SearchInput {...defaultProps} value=" a " minLength={2} />,
    );

    const form = container.querySelector("form") as HTMLFormElement;
    const submitEvent = createEvent.submit(form);
    fireEvent(form, submitEvent);

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(defaultProps.onSubmit).not.toHaveBeenCalled();
  });

  it("prevents default submit and calls onSubmit when trimmed value meets minLength", () => {
    const { container } = render(
      <SearchInput {...defaultProps} value="  ab  " minLength={2} />,
    );

    const form = container.querySelector("form") as HTMLFormElement;
    const submitEvent = createEvent.submit(form);
    fireEvent(form, submitEvent);

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(defaultProps.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("calls onSubmit when trimmed value exceeds minLength", () => {
    const { container } = render(
      <SearchInput {...defaultProps} value="threads" minLength={2} />,
    );

    const form = container.querySelector("form") as HTMLFormElement;
    const submitEvent = createEvent.submit(form);
    fireEvent(form, submitEvent);

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(defaultProps.onSubmit).toHaveBeenCalledTimes(1);
  });
});
