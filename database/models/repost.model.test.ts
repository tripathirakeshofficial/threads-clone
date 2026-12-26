import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import Repost from "@/database/models/repost.model";

describe("database/models/repost.model", () => {
  it("registers the Repost model with expected schema paths, refs, and timestamps", () => {
    expect(Repost.modelName).toBe("Repost");

    const userIdPath = Repost.schema.path("userId");
    const threadIdPath = Repost.schema.path("threadId");

    expect(userIdPath).toBeDefined();
    expect(userIdPath.instance).toBe("ObjectId");
    expect(userIdPath.options.ref).toBe("User");
    expect(userIdPath.isRequired).toBe(true);

    expect(threadIdPath).toBeDefined();
    expect(threadIdPath.instance).toBe("ObjectId");
    expect(threadIdPath.options.ref).toBe("Thread");
    expect(threadIdPath.isRequired).toBe(true);

    expect(Repost.schema.path("createdAt")).toBeDefined();
    expect(Repost.schema.path("updatedAt")).toBeDefined();
  });

  it("defines unique compound and timeline indexes", () => {
    const indexes = Repost.schema.indexes();

    const uniquePairIndex = indexes.find(
      ([fields]) => fields.userId === 1 && fields.threadId === 1,
    );
    expect(uniquePairIndex?.[1]).toMatchObject({ unique: true });

    const userTimelineIndex = indexes.find(
      ([fields]) => fields.userId === 1 && fields.createdAt === -1,
    );
    expect(userTimelineIndex).toBeDefined();
  });

  it("validates a Repost document with valid ObjectIds and rejects missing fields", async () => {
    const validDoc = new Repost({
      userId: new Types.ObjectId(),
      threadId: new Types.ObjectId(),
    });
    await expect(validDoc.validate()).resolves.toBeUndefined();

    const invalidDoc = new Repost({});
    await expect(invalidDoc.validate()).rejects.toMatchObject({
      errors: {
        userId: expect.anything(),
        threadId: expect.anything(),
      },
    });
  });
});
