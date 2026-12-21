import { describe, expect, it, vi } from "vitest";

import User from "@/database/models/user.model";

const getValidationError = async (doc: { validate: () => Promise<void> }) => {
  try {
    await doc.validate();
  } catch (error) {
    return error as { errors: Record<string, { kind?: string }> };
  }

  return undefined;
};

describe("database/models/user.model", () => {
  it("accepts a valid user, trims fields, lowercases username, and defaults bio", async () => {
    const doc = new User({
      clerkId: "  user_abc  ",
      username: "  Alice_Dev  ",
      name: "  Alice  ",
      image: "  https://img.clerk.com/alice.png  ",
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.clerkId).toBe("user_abc");
    expect(doc.username).toBe("alice_dev");
    expect(doc.name).toBe("Alice");
    expect(doc.bio).toBe("");
    expect(doc.image).toBe("https://img.clerk.com/alice.png");
  });

  it("enforces required fields, minlength, and maxlength rules", async () => {
    const missing = await getValidationError(new User({}));
    expect(missing?.errors.clerkId?.kind).toBe("required");
    expect(missing?.errors.username?.kind).toBe("required");
    expect(missing?.errors.name?.kind).toBe("required");
    expect(missing?.errors.image?.kind).toBe("required");

    const tooShort = await getValidationError(
      new User({
        clerkId: "user_1",
        username: "  ab  ",
        name: "Al",
        image: "https://img.clerk.com/a.png",
      }),
    );
    expect(tooShort?.errors.username?.kind).toBe("minlength");
    expect(tooShort?.errors.name?.kind).toBe("minlength");

    const tooLong = await getValidationError(
      new User({
        clerkId: "user_1",
        username: "u".repeat(31),
        name: "n".repeat(31),
        bio: "b".repeat(1001),
        image: "https://img.clerk.com/a.png",
      }),
    );
    expect(tooLong?.errors.username?.kind).toBe("maxlength");
    expect(tooLong?.errors.name?.kind).toBe("maxlength");
    expect(tooLong?.errors.bio?.kind).toBe("maxlength");
  });

  it("configures timestamps, immutable clerkId, and unique constraints", () => {
    expect(User.modelName).toBe("User");
    expect(User.schema.options.timestamps).toBe(true);
    expect(User.schema.path("clerkId").options).toMatchObject({
      unique: true,
      immutable: true,
      trim: true,
      required: true,
    });
    expect(User.schema.path("username").options).toMatchObject({
      unique: true,
      lowercase: true,
      trim: true,
      required: true,
    });
  });

  it("reuses an existing compiled model from mongoose.models", async () => {
    vi.resetModules();
    const freshMongoose = (await import("mongoose")).default;
    const previous = freshMongoose.models.User;
    const sentinelModel = { sentinel: true };
    freshMongoose.models.User = sentinelModel as never;

    try {
      const { default: ReusedUser } =
        await import("@/database/models/user.model");
      expect(ReusedUser).toBe(sentinelModel);
    } finally {
      if (previous) {
        freshMongoose.models.User = previous;
      } else {
        delete freshMongoose.models.User;
      }
    }
  });
});
