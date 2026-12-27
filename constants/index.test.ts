import { describe, expect, it } from "vitest";

import { communityTabs, profileTabs, sidebarLinks } from "./index";

describe("constants/index", () => {
  it("defines the expected sidebar navigation links", () => {
    expect(sidebarLinks).toEqual([
      {
        imgURL: "/assets/home.svg",
        route: "/",
        label: "Home",
      },
      {
        imgURL: "/assets/search.svg",
        route: "/search",
        label: "Search",
      },
      {
        imgURL: "/assets/heart.svg",
        route: "/activity",
        label: "Activity",
      },
      {
        imgURL: "",
        route: "/conversations",
        label: "Conversations",
      },
      {
        imgURL: "/assets/community.svg",
        route: "/communities",
        label: "Communities",
      },
      {
        imgURL: "/assets/bookmark.svg",
        route: "/saved",
        label: "Saved",
      },
      {
        imgURL: "/assets/user.svg",
        route: "/profile",
        label: "Profile",
      },
    ]);
  });

  it("defines the expected profile tabs", () => {
    expect(profileTabs).toEqual([
      { value: "threads", label: "Threads", icon: "/assets/reply.svg" },
      { value: "replies", label: "Replies", icon: "/assets/members.svg" },
      { value: "tagged", label: "Tagged", icon: "/assets/tag.svg" },
    ]);
  });

  it("defines the expected community tabs", () => {
    expect(communityTabs).toEqual([
      { value: "threads", label: "Threads", icon: "/assets/reply.svg" },
      { value: "members", label: "Members", icon: "/assets/members.svg" },
      { value: "requests", label: "Requests", icon: "/assets/request.svg" },
    ]);
  });
});
