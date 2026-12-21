import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SearchTabs from "@/components/search/SearchTabs";
import type { SearchTab } from "@/lib/validations/search";

describe("components/search/SearchTabs", () => {
  const onTabChangeMock = vi.fn();

  const defaultProps: ComponentProps<typeof SearchTabs> = {
    activeTab: "top",
    canSearch: false,
    counts: null,
    onTabChange: onTabChangeMock,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the search categories tablist and all four tabs without counts when counts is null", () => {
    render(<SearchTabs {...defaultProps} canSearch counts={null} />);

    const tablist = screen.getByRole("tablist", { name: "Search categories" });
    const tabs = within(tablist).getAllByRole("tab");

    expect(tabs).toHaveLength(4);
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Top",
      "People",
      "Usernames",
      "Threads",
    ]);

    for (const tab of tabs) {
      expect(tab).toHaveAttribute("type", "button");
      expect(tab.querySelector("span")).toBeNull();
    }
  });

  it("hides counts when canSearch is false even when counts are provided", () => {
    render(
      <SearchTabs
        {...defaultProps}
        canSearch={false}
        counts={{ people: 3, usernames: 2, threads: 5 }}
      />,
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Top",
      "People",
      "Usernames",
      "Threads",
    ]);
    expect(tabs.every((tab) => tab.querySelector("span") === null)).toBe(true);
  });

  it.each<{ value: SearchTab; label: string }>([
    { value: "top", label: "Top" },
    { value: "people", label: "People" },
    { value: "usernames", label: "Usernames" },
    { value: "threads", label: "Threads" },
  ])(
    "marks only $label as selected with active styles when activeTab is $value",
    ({ value, label }) => {
      render(<SearchTabs {...defaultProps} activeTab={value} />);

      const tabs = screen.getAllByRole("tab");

      for (const tab of tabs) {
        const isExpectedActive = tab.textContent === label;
        expect(tab).toHaveAttribute("aria-selected", String(isExpectedActive));

        if (isExpectedActive) {
          expect(tab).toHaveClass("text-light-1", "after:bg-primary-500");
          expect(tab).not.toHaveClass("text-gray-500", "hover:text-light-1");
        } else {
          expect(tab).toHaveClass("text-gray-500", "hover:text-light-1");
          expect(tab).not.toHaveClass("after:bg-primary-500");
        }
      }
    },
  );

  it("renders per-tab counts and sums all categories for Top when canSearch is true", () => {
    render(
      <SearchTabs
        {...defaultProps}
        canSearch
        counts={{ people: 3, usernames: 2, threads: 5 }}
      />,
    );

    const expected = [
      { label: "Top", count: "10" },
      { label: "People", count: "3" },
      { label: "Usernames", count: "2" },
      { label: "Threads", count: "5" },
    ];

    const tabs = screen.getAllByRole("tab");
    expected.forEach(({ label, count }, index) => {
      const tab = tabs[index];
      expect(tab.textContent).toBe(`${label}${count}`);
      expect(within(tab).getByText(count)).toBeInTheDocument();
    });
  });

  it("renders zero counts when canSearch is true and all category counts are 0", () => {
    render(
      <SearchTabs
        {...defaultProps}
        canSearch
        counts={{ people: 0, usernames: 0, threads: 0 }}
      />,
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Top0",
      "People0",
      "Usernames0",
      "Threads0",
    ]);
  });

  it("calls onTabChange with the selected tab value when each tab is clicked", () => {
    render(<SearchTabs {...defaultProps} />);

    fireEvent.click(screen.getByRole("tab", { name: /^Top/ }));
    fireEvent.click(screen.getByRole("tab", { name: /^People/ }));
    fireEvent.click(screen.getByRole("tab", { name: /^Usernames/ }));
    fireEvent.click(screen.getByRole("tab", { name: /^Threads/ }));

    expect(onTabChangeMock).toHaveBeenCalledTimes(4);
    expect(onTabChangeMock).toHaveBeenNthCalledWith(1, "top");
    expect(onTabChangeMock).toHaveBeenNthCalledWith(2, "people");
    expect(onTabChangeMock).toHaveBeenNthCalledWith(3, "usernames");
    expect(onTabChangeMock).toHaveBeenNthCalledWith(4, "threads");
  });
});
