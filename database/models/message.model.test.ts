import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import Message from "@/database/models/message.model";

describe("database/models/message.model", () => {
  it("registers the Message model with expected defaults", () => {
    expect(Message.modelName).toBe("Message");

    const conversationId = new Types.ObjectId();
    const senderId = new Types.ObjectId();

    const doc = new Message({
      conversationId,
      senderId,
    });

    expect(doc.text).toBe("");
    expect(doc.media).toEqual([]);
    expect(doc.sharedThreadId).toBeNull();
    expect(doc.editedAt).toBeNull();
    expect(doc.deletedAt).toBeNull();
  });

  it("validates nested media items and text max length", () => {
    const conversationId = new Types.ObjectId();
    const senderId = new Types.ObjectId();

    const invalid = new Message({
      conversationId,
      senderId,
      text: "a".repeat(2001),
      media: [{ url: "https://example.com/img.png" }],
    });

    const err = invalid.validateSync();
    expect(err?.errors.text).toBeDefined();
    expect(err?.errors["media.0.key"]).toBeDefined();
  });

  it("defines the cursor pagination index", () => {
    const indexes = Message.schema.indexes();
    const hasPaginationIndex = indexes.some(
      ([fields]) =>
        fields.conversationId === 1 &&
        fields.createdAt === -1 &&
        fields._id === -1,
    );

    expect(hasPaginationIndex).toBe(true);
    expect(mongoose.models.Message).toBeDefined();
  });
});
