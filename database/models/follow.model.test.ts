import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import Follow from "@/database/models/follow.model";

describe("database/models/follow.model", () => {
  it("defines required follower, following, and status schema fields", () => {
    const followerPath = Follow.schema.path(
      "follower",
    ) as mongoose.SchemaType & {
      options: Record<string, unknown>;
    };
    const followingPath = Follow.schema.path(
      "following",
    ) as mongoose.SchemaType & {
      options: Record<string, unknown>;
    };
    const statusPath = Follow.schema.path("status") as mongoose.SchemaType & {
      options: Record<string, unknown>;
    };

    expect(followerPath.options.ref).toBe("User");
    expect(followerPath.options.required).toBe(true);

    expect(followingPath.options.ref).toBe("User");
    expect(followingPath.options.required).toBe(true);

    expect(statusPath.options.enum).toEqual(["active", "pending"]);
    expect(statusPath.options.default).toBe("active");
    expect(statusPath.options.required).toBe(true);
    expect(Follow.schema.get("timestamps")).toBe(true);
  });

  it("registers unique and query indexes", () => {
    const indexes = Follow.schema.indexes();

    expect(indexes).toContainEqual([
      { follower: 1, following: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(indexes).toContainEqual([
      { following: 1, status: 1, createdAt: -1 },
      expect.any(Object),
    ]);
    expect(indexes).toContainEqual([
      { follower: 1, status: 1, createdAt: -1 },
      expect.any(Object),
    ]);
  });
});
