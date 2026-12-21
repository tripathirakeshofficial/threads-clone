import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import Like from "@/database/models/like.model";

const getValidationError = async (doc: { validate: () => Promise<void> }) => {
  try {
    await doc.validate();
  } catch (error) {
    return error as { errors: Record<string, { kind?: string }> };
  }

  return undefined;
};

describe("database/models/like.model", () => {
  it("accepts a valid like document", async () => {
    const userId = new Types.ObjectId();
    const threadId = new Types.ObjectId();
    const doc = new Like({ userId, threadId });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.userId.equals(userId)).toBe(true);
    expect(doc.threadId.equals(threadId)).toBe(true);
  });

  it("requires userId and threadId", async () => {
    const error = await getValidationError(new Like({}));
    expect(error?.errors.userId?.kind).toBe("required");
    expect(error?.errors.threadId?.kind).toBe("required");
  });

  it("configures timestamps, refs, and unique/lookup indexes", () => {
    expect(Like.modelName).toBe("Like");
    expect(Like.schema.options.timestamps).toBe(true);
    expect(Like.schema.path("userId").options).toMatchObject({ ref: "User" });
    expect(Like.schema.path("threadId").options).toMatchObject({
      ref: "Thread",
    });

    expect(Like.schema.indexes()).toEqual(
      expect.arrayContaining([
        [{ userId: 1, threadId: 1 }, expect.objectContaining({ unique: true })],
        [{ threadId: 1 }, expect.any(Object)],
      ]),
    );
  });

  it("reuses an existing compiled model from mongoose.models", async () => {
    vi.resetModules();
    const freshMongoose = (await import("mongoose")).default;
    const previous = freshMongoose.models.Like;
    const sentinelModel = { sentinel: true };
    freshMongoose.models.Like = sentinelModel as never;

    try {
      const { default: ReusedLike } =
        await import("@/database/models/like.model");
      expect(ReusedLike).toBe(sentinelModel);
    } finally {
      if (previous) {
        freshMongoose.models.Like = previous;
      } else {
        delete freshMongoose.models.Like;
      }
    }
  });
});
