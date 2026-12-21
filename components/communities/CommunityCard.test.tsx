import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    ...props
  }: {
    src: string;
    alt: string;
    [key: string]: unknown;
  }) => <img src={src} alt={alt} {...props} />,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import CommunityCard from "@/components/communities/CommunityCard";

describe("components/communities/CommunityCard", () => {
  const baseCommunity = {
    publicId: "comm_123",
    name: "Next.js Builders",
    description: "Sharing App Router patterns and tips.",
    image: "https://cdn.example.com/nextjs.png",
    visibility: "public" as const,
    memberCount: 12,
    ownerId: {
      name: "Alice",
      username: "alice",
      image: "https://img.clerk.com/alice.png",
    },
  };

  it("renders a public community card with image, description, plural member count, and links", () => {
    render(<CommunityCard community={baseCommunity} />);

    expect(screen.getByAltText("Next.js Builders Community")).toHaveAttribute(
      "src",
      "https://cdn.example.com/nextjs.png",
    );
    expect(screen.getByAltText("Alice's profile picture")).toHaveAttribute(
      "src",
      "https://img.clerk.com/alice.png",
    );

    expect(
      screen.getByRole("link", { name: "Next.js Builders" }),
    ).toHaveAttribute("href", "/communities/comm_123");
    expect(
      screen.getByRole("link", { name: "View Community" }),
    ).toHaveAttribute("href", "/communities/comm_123");
    expect(screen.getByRole("link", { name: "Alice" })).toHaveAttribute(
      "href",
      "/@alice",
    );

    expect(screen.getByText("Public Community")).toBeInTheDocument();
    expect(screen.getByText("12 members")).toBeInTheDocument();
    expect(
      screen.getByText("Sharing App Router patterns and tips."),
    ).toBeInTheDocument();
    expect(screen.getByText("Created by")).toBeInTheDocument();
  });

  it("renders private label, singular member count, and fallbacks for empty fields", () => {
    render(
      <CommunityCard
        community={{
          ...baseCommunity,
          visibility: "private",
          memberCount: 1,
          image: "",
          description: "",
          ownerId: {
            ...baseCommunity.ownerId,
            image: "",
          },
        }}
      />,
    );

    expect(screen.getByText("Private Community")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.getByText("No description available.")).toBeInTheDocument();
    expect(screen.getByAltText("Next.js Builders Community")).toHaveAttribute(
      "src",
      "/assets/community.svg",
    );
    expect(screen.getByAltText("Alice's profile picture")).toHaveAttribute(
      "src",
      "/assets/profile.svg",
    );
  });

  it("switches the community image to the fallback on error and ignores repeat errors", () => {
    render(<CommunityCard community={baseCommunity} />);

    const communityImage = screen.getByAltText("Next.js Builders Community");
    expect(communityImage).toHaveAttribute(
      "src",
      "https://cdn.example.com/nextjs.png",
    );

    fireEvent.error(communityImage);
    expect(communityImage).toHaveAttribute("src", "/assets/community.svg");

    fireEvent.error(communityImage);
    expect(communityImage).toHaveAttribute("src", "/assets/community.svg");
  });
});
