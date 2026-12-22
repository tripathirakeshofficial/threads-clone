import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import Thread from "@/database/models/thread.model";

const getValidationError = async (doc: { validate: () => Promise<void> }) => {
  try {
    await doc.validate();
  } catch (error) {
    return error as { errors: Record<string, { kind?: string }> };
  }

  return undefined;
};

describe("database/models/thread.model", () => {
  it("accepts a valid root thread, trims strings, and applies null defaults", async () => {
    const authorId = new Types.ObjectId();
    const doc = new Thread({
      publicId: "  th_123  ",
      text: "  Hello world  ",
      author: authorId,
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.publicId).toBe("th_123");
    expect(doc.text).toBe("Hello world");
    expect(doc.media).toEqual([]);
    expect(doc.author.equals(authorId)).toBe(true);
    expect(doc.parentId).toBeNull();
    expect(doc.communityId).toBeNull();
  });

  it("accepts an image-only thread and rejects more than 5 images", async () => {
    const authorId = new Types.ObjectId();

    const imageOnly = new Thread({
      publicId: "th_img_1",
      text: "",
      media: [{ url: "https://utfs.io/f/img1.png", key: "img1" }],
      author: authorId,
    });
    await expect(imageOnly.validate()).resolves.toBeUndefined();

    const tooManyImages = await getValidationError(
      new Thread({
        publicId: "th_img_6",
        text: "",
        media: Array.from({ length: 6 }, (_, i) => ({
          url: `https://utfs.io/f/img${i}.png`,
          key: `img${i}`,
        })),
        author: authorId,
      }),
    );
    expect(tooManyImages?.errors.media?.kind).toBe("user defined");
  });

  it("accepts a valid reply belonging to a parent thread and community", async () => {
    const authorId = new Types.ObjectId();
    const parentId = new Types.ObjectId();
    const communityId = new Types.ObjectId();

    const doc = new Thread({
      publicId: "th_reply_1",
      text: "Reply text",
      author: authorId,
      parentId,
      communityId,
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.parentId?.equals(parentId)).toBe(true);
    expect(doc.communityId?.equals(communityId)).toBe(true);
  });

  it("enforces required fields and text maxlength", async () => {
    const missing = await getValidationError(new Thread({}));
    expect(missing?.errors.publicId?.kind).toBe("required");
    expect(missing?.errors.text?.kind).toBe("user defined");
    expect(missing?.errors.author?.kind).toBe("required");

    const tooLong = await getValidationError(
      new Thread({
        publicId: "th_long",
        text: "a".repeat(501),
        author: new Types.ObjectId(),
      }),
    );
    expect(tooLong?.errors.text?.kind).toBe("maxlength");
  });

  it("configures timestamps, immutable publicId, refs, and indexes", () => {
    expect(Thread.modelName).toBe("Thread");
    expect(Thread.schema.options.timestamps).toBe(true);
    expect(Thread.schema.path("publicId").options).toMatchObject({
      immutable: true,
      trim: true,
      required: true,
    });
    expect(Thread.schema.path("author").options).toMatchObject({ ref: "User" });
    expect(Thread.schema.path("parentId").options).toMatchObject({
      ref: "Thread",
    });
    expect(Thread.schema.path("communityId").options).toMatchObject({
      ref: "Community",
    });

    expect(Thread.schema.indexes()).toEqual(
      expect.arrayContaining([
        [{ publicId: 1 }, expect.objectContaining({ unique: true })],
        [{ author: 1, createdAt: -1 }, expect.any(Object)],
        [{ parentId: 1, createdAt: 1 }, expect.any(Object)],
        [{ communityId: 1, parentId: 1, createdAt: 1 }, expect.any(Object)],
      ]),
    );
  });

  it("reuses an existing compiled model from mongoose.models", async () => {
    vi.resetModules();
    const freshMongoose = (await import("mongoose")).default;
    const previous = freshMongoose.models.Thread;
    const sentinelModel = { sentinel: true };
    freshMongoose.models.Thread = sentinelModel as never;

    try {
      const { default: ReusedThread } =
        await import("@/database/models/thread.model");
      expect(ReusedThread).toBe(sentinelModel);
    } finally {
      if (previous) {
        freshMongoose.models.Thread = previous;
      } else {
        delete freshMongoose.models.Thread;
      }
    }
  });
});
