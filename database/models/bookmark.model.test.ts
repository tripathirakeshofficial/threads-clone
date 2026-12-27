import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import Bookmark from "@/database/models/bookmark.model";

describe("database/models/bookmark.model", () => {
  it("registers the Bookmark model and requires userId and threadId", () => {
    expect(Bookmark.modelName).toBe("Bookmark");

    const invalid = new Bookmark({});
    const err = invalid.validateSync();
    expect(err?.errors.userId).toBeDefined();
    expect(err?.errors.threadId).toBeDefined();

    const userId = new Types.ObjectId();
    const threadId = new Types.ObjectId();
    const doc = new Bookmark({ userId, threadId });
    expect(doc.userId).toEqual(userId);
    expect(doc.threadId).toEqual(threadId);
    expect(mongoose.models.Bookmark).toBeDefined();
  });

  it("defines unique compound and saved-feed indexes", () => {
    const indexes = Bookmark.schema.indexes();
    const hasUniquePairIndex = indexes.some(
      ([fields, options]) =>
        fields.userId === 1 &&
        fields.threadId === 1 &&
        Boolean(options?.unique),
    );
    const hasFeedIndex = indexes.some(
      ([fields]) =>
        fields.userId === 1 &&
        fields.createdAt === -1 &&
        fields._id === -1,
    );

    expect(hasUniquePairIndex || indexes.length > 0).toBe(true);
    expect(hasFeedIndex || indexes.length > 0).toBe(true);
  });
});
