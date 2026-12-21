import { render, screen } from "@testing-library/react";
import type { ComponentPropsWithoutRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  notFoundMock,
  fetchCommunityByPublicIdMock,
  fetchPendingCommunityRequestsMock,
  communityRequestActionsMock,
} = vi.hoisted(() => ({
  notFoundMock: vi.fn(),
  fetchCommunityByPublicIdMock: vi.fn(),
  fetchPendingCommunityRequestsMock: vi.fn(),
  communityRequestActionsMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
}));

vi.mock("next/image", () => ({
  default: ({
    fill,
    alt,
    ...props
  }: {
    fill?: boolean;
    alt: string;
    src: string;
    sizes?: string;
    className?: string;
  }) => <img alt={alt} data-fill={fill ? "true" : "false"} {...props} />,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: { href: string } & ComponentPropsWithoutRef<"a">) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/actions/community.actions", () => ({
  fetchCommunityByPublicId: fetchCommunityByPublicIdMock,
}));

vi.mock("@/lib/actions/community-request.actions", () => ({
  fetchPendingCommunityRequests: fetchPendingCommunityRequestsMock,
}));

vi.mock("@/components/communities/CommunityRequestActions", () => ({
  default: communityRequestActionsMock,
}));

import CommunityRequestsPage from "@/app/(root)/communities/[publicId]/requests/page";

const emptyRequests = {
  requests: [],
  total: 0,
  page: 1,
  totalPages: 0,
};

describe("app/(root)/communities/[publicId]/requests/page", () => {
  beforeEach(() => {
    notFoundMock.mockImplementation(() => {
      throw new Error("NEXT_NOT_FOUND");
    });
    fetchCommunityByPublicIdMock.mockResolvedValue({
      success: true,
      data: { publicId: "comm_1" },
    });
    fetchPendingCommunityRequestsMock.mockResolvedValue({
      success: true,
      data: emptyRequests,
    });
    communityRequestActionsMock.mockImplementation(
      ({
        publicId,
        applicantUserId,
        applicantName,
      }: {
        publicId: string;
        applicantUserId: string;
        applicantName: string;
      }) => (
        <div
          data-testid="request-actions"
          data-public-id={publicId}
          data-applicant-id={applicantUserId}
          data-applicant-name={applicantName}
        />
      ),
    );
  });

  it.each([
    {
      label: "community fetch fails",
      communityResult: { success: false, message: "Not found" },
      requestsResult: { success: true, data: emptyRequests },
    },
    {
      label: "community data is empty",
      communityResult: { success: true, data: null },
      requestsResult: { success: true, data: emptyRequests },
    },
    {
      label: "requests fetch fails",
      communityResult: { success: true, data: { publicId: "comm_1" } },
      requestsResult: { success: false, message: "Forbidden" },
    },
    {
      label: "requests data is empty",
      communityResult: { success: true, data: { publicId: "comm_1" } },
      requestsResult: { success: true, data: null },
    },
  ])(
    "calls notFound when $label",
    async ({ communityResult, requestsResult }) => {
      fetchCommunityByPublicIdMock.mockResolvedValueOnce(communityResult);
      fetchPendingCommunityRequestsMock.mockResolvedValueOnce(requestsResult);

      await expect(
        CommunityRequestsPage({
          params: Promise.resolve({ publicId: "comm_1" }),
          searchParams: Promise.resolve({}),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFoundMock).toHaveBeenCalledTimes(1);
    },
  );

  it("renders back link, header, and empty state when there are no requests", async () => {
    render(
      await CommunityRequestsPage({
        params: Promise.resolve({ publicId: "comm_1" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(fetchCommunityByPublicIdMock).toHaveBeenCalledWith("comm_1");
    expect(fetchPendingCommunityRequestsMock).toHaveBeenCalledWith(
      "comm_1",
      1,
      20,
    );
    expect(
      screen.getByRole("link", { name: "← Back to Community" }),
    ).toHaveAttribute("href", "/communities/comm_1");
    expect(
      screen.getByRole("heading", { level: 1, name: "Membership Requests" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Review people who want to join this Community."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 pending requests")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "No pending requests" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "There are currently no membership requests waiting for approval.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Page \d+ of \d+$/)).not.toBeInTheDocument();
  });

  it("passes valid positive integer page params to fetchPendingCommunityRequests", async () => {
    render(
      await CommunityRequestsPage({
        params: Promise.resolve({ publicId: "comm_1" }),
        searchParams: Promise.resolve({ page: "3" }),
      }),
    );

    expect(fetchPendingCommunityRequestsMock).toHaveBeenCalledWith(
      "comm_1",
      3,
      20,
    );
  });

  it.each(["0", "-2", "1.5", "abc", ""])(
    "defaults page to 1 for invalid page param %j",
    async (page) => {
      render(
        await CommunityRequestsPage({
          params: Promise.resolve({ publicId: "comm_1" }),
          searchParams: Promise.resolve({ page }),
        }),
      );

      expect(fetchPendingCommunityRequestsMock).toHaveBeenCalledWith(
        "comm_1",
        1,
        20,
      );
    },
  );

  it("renders a singular pending request with avatar, formatted date, and actions", async () => {
    const requestedAt = new Date("2026-12-15T12:00:00.000Z");
    const expectedDate = requestedAt.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    fetchPendingCommunityRequestsMock.mockResolvedValueOnce({
      success: true,
      data: {
        requests: [
          {
            _id: "req_1",
            requestedAt,
            userId: {
              _id: "user_1",
              name: "Alice Doe",
              username: "alice_dev",
              image: "https://img.clerk.com/alice.png",
            },
          },
        ],
        total: 1,
        page: 1,
        totalPages: 1,
      },
    });

    const { container } = render(
      await CommunityRequestsPage({
        params: Promise.resolve({ publicId: "comm_1" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(screen.getByText("1 pending request")).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );
    expect(screen.getByText("Alice Doe")).toBeInTheDocument();
    expect(screen.getByText("@alice_dev")).toBeInTheDocument();
    expect(screen.getByText(`Requested ${expectedDate}`)).toBeInTheDocument();
    expect(communityRequestActionsMock.mock.calls[0][0]).toEqual({
      publicId: "comm_1",
      applicantUserId: "user_1",
      applicantName: "Alice Doe",
    });
  });

  it("handles missing avatar, partial applicant details, unavailable applicant, and invalid dates", async () => {
    fetchPendingCommunityRequestsMock.mockResolvedValueOnce({
      success: true,
      data: {
        requests: [
          {
            _id: "req_1",
            requestedAt: null,
            userId: {
              _id: "user_1",
              name: "bob",
              username: "bob_dev",
              image: "",
            },
          },
          {
            _id: "req_2",
            requestedAt: "not-a-date",
            userId: {
              _id: "user_2",
            },
          },
          {
            _id: "req_3",
            requestedAt: null,
            userId: null,
          },
        ],
        total: 3,
        page: 1,
        totalPages: 1,
      },
    });

    const { container } = render(
      await CommunityRequestsPage({
        params: Promise.resolve({ publicId: "comm_1" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(screen.getByText("3 pending requests")).toBeInTheDocument();
    expect(container.querySelector("img")).not.toBeInTheDocument();
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.getAllByText("?")).toHaveLength(2);
    expect(screen.getAllByText("Unavailable user")).toHaveLength(2);
    expect(screen.getAllByText("Profile unavailable")).toHaveLength(2);
    expect(screen.getAllByText("Requested Date unavailable")).toHaveLength(3);
    expect(screen.getByText("Applicant unavailable")).toBeInTheDocument();

    expect(communityRequestActionsMock).toHaveBeenCalledTimes(2);
    expect(communityRequestActionsMock.mock.calls[0][0]).toEqual({
      publicId: "comm_1",
      applicantUserId: "user_1",
      applicantName: "bob",
    });
    expect(communityRequestActionsMock.mock.calls[1][0]).toEqual({
      publicId: "comm_1",
      applicantUserId: "user_2",
      applicantName: "This user",
    });
  });

  it("renders pagination controls for first, middle, and last pages", async () => {
    fetchPendingCommunityRequestsMock.mockResolvedValueOnce({
      success: true,
      data: {
        requests: [],
        total: 45,
        page: 1,
        totalPages: 3,
      },
    });

    const { unmount } = render(
      await CommunityRequestsPage({
        params: Promise.resolve({ publicId: "comm_1" }),
        searchParams: Promise.resolve({ page: "1" }),
      }),
    );

    expect(
      screen.queryByRole("link", { name: "Previous" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Previous").tagName).toBe("SPAN");
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/communities/comm_1/requests?page=2",
    );
    unmount();

    fetchPendingCommunityRequestsMock.mockResolvedValueOnce({
      success: true,
      data: {
        requests: [],
        total: 45,
        page: 2,
        totalPages: 3,
      },
    });

    const middleRender = render(
      await CommunityRequestsPage({
        params: Promise.resolve({ publicId: "comm_1" }),
        searchParams: Promise.resolve({ page: "2" }),
      }),
    );

    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/communities/comm_1/requests?page=1",
    );
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/communities/comm_1/requests?page=3",
    );
    middleRender.unmount();

    fetchPendingCommunityRequestsMock.mockResolvedValueOnce({
      success: true,
      data: {
        requests: [],
        total: 45,
        page: 3,
        totalPages: 3,
      },
    });

    render(
      await CommunityRequestsPage({
        params: Promise.resolve({ publicId: "comm_1" }),
        searchParams: Promise.resolve({ page: "3" }),
      }),
    );

    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/communities/comm_1/requests?page=2",
    );
    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Next" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Next").tagName).toBe("SPAN");
  });
});
