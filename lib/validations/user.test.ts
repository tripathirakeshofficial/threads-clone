import { describe, expect, it } from "vitest";

import { UserValidation } from "@/lib/validations/user";

describe("UserValidation", () => {
  it("trims fields, lowercases username, and defaults bio", () => {
    const result = UserValidation.safeParse({
      profile_photo: "  https://example.com/photo.jpg  ",
      name: "  Rakesh  ",
      username: "  Rakesh_Dev01  ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        profile_photo: "https://example.com/photo.jpg",
        name: "Rakesh",
        username: "rakesh_dev01",
        bio: "",
      });
    }
  });

  it("rejects invalid photo URLs, short names, and illegal username characters", () => {
    expect(
      UserValidation.safeParse({
        profile_photo: "invalid-url",
        name: "Rakesh",
        username: "rakesh_dev",
      }).success,
    ).toBe(false);

    expect(
      UserValidation.safeParse({
        profile_photo: "https://example.com/photo.jpg",
        name: "Ra",
        username: "rakesh_dev",
      }).success,
    ).toBe(false);

    expect(
      UserValidation.safeParse({
        profile_photo: "https://example.com/photo.jpg",
        name: "Rakesh",
        username: "rakesh-dev!",
      }).success,
    ).toBe(false);
  });
});
