import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import Community from "@/database/models/community.model";

const getValidationError = async (doc: { validate: () => Promise<void> }) => {
  try {
    await doc.validate();
  } catch (error) {
    return error as { errors: Record<string, { kind?: string }> };
  }

  return undefined;
};

describe("database/models/community.model", () => {
  it("accepts a valid community, trims strings, and applies defaults", async () => {
    const ownerId = new Types.ObjectId();
    const doc = new Community({
      publicId: "  comm_123  ",
      name: "  TypeScript Devs  ",
      ownerId,
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.publicId).toBe("comm_123");
    expect(doc.name).toBe("TypeScript Devs");
    expect(doc.description).toBe("");
    expect(doc.image).toBe("");
    expect(doc.rules).toEqual([]);
    expect(doc.visibility).toBe("public");
    expect(doc.status).toBe("active");
    expect(doc.ownerId.equals(ownerId)).toBe(true);
  });

  it("accepts private visibility, deleting status, and custom rules", async () => {
    const doc = new Community({
      publicId: "comm_priv",
      name: "Private Group",
      description: "  Members only  ",
      image: "  https://utfs.io/f/banner.png  ",
      rules: ["Be respectful", "Stay on topic"],
      visibility: "private",
      status: "deleting",
      ownerId: new Types.ObjectId(),
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.description).toBe("Members only");
    expect(doc.image).toBe("https://utfs.io/f/banner.png");
    expect(doc.rules).toEqual(["Be respectful", "Stay on topic"]);
    expect(doc.visibility).toBe("private");
    expect(doc.status).toBe("deleting");
  });

  it("enforces required fields, length limits, and enum constraints", async () => {
    const missing = await getValidationError(new Community({}));
    expect(missing?.errors.publicId?.kind).toBe("required");
    expect(missing?.errors.name?.kind).toBe("required");
    expect(missing?.errors.ownerId?.kind).toBe("required");

    const invalid = await getValidationError(
      new Community({
        publicId: "comm_bad",
        name: "ab",
        description: "d".repeat(1001),
        visibility: "secret",
        status: "archived",
        ownerId: new Types.ObjectId(),
      }),
    );
    expect(invalid?.errors.name?.kind).toBe("minlength");
    expect(invalid?.errors.description?.kind).toBe("maxlength");
    expect(invalid?.errors.visibility?.kind).toBe("enum");
    expect(invalid?.errors.status?.kind).toBe("enum");

    const nameTooLong = await getValidationError(
      new Community({
        publicId: "comm_long",
        name: "n".repeat(51),
        ownerId: new Types.ObjectId(),
      }),
    );
    expect(nameTooLong?.errors.name?.kind).toBe("maxlength");
  });

  it("configures timestamps, immutable unique publicId, ownerId ref, and indexes", () => {
    expect(Community.modelName).toBe("Community");
    expect(Community.schema.options.timestamps).toBe(true);
    expect(Community.schema.path("publicId").options).toMatchObject({
      unique: true,
      immutable: true,
      trim: true,
      required: true,
    });
    expect(Community.schema.path("ownerId").options).toMatchObject({
      ref: "User",
    });

    expect(Community.schema.indexes()).toEqual(
      expect.arrayContaining([
        [{ ownerId: 1 }, expect.any(Object)],
        [{ visibility: 1, createdAt: -1 }, expect.any(Object)],
        [{ status: 1, createdAt: -1, _id: -1 }, expect.any(Object)],
      ]),
    );
  });

  it("reuses an existing compiled model from mongoose.models", async () => {
    vi.resetModules();
    const freshMongoose = (await import("mongoose")).default;
    const previous = freshMongoose.models.Community;
    const sentinelModel = { sentinel: true };
    freshMongoose.models.Community = sentinelModel as never;

    try {
      const { default: ReusedCommunity } =
        await import("@/database/models/community.model");
      expect(ReusedCommunity).toBe(sentinelModel);
    } finally {
      if (previous) {
        freshMongoose.models.Community = previous;
      } else {
        delete freshMongoose.models.Community;
      }
    }
  });
});
