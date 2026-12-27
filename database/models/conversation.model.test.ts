import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import Conversation from "@/database/models/conversation.model";

describe("database/models/conversation.model", () => {
  it("registers the Conversation model with expected defaults", () => {
    expect(Conversation.modelName).toBe("Conversation");

    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();

    const doc = new Conversation({
      participants: [userA, userB],
      directKey: `${String(userA)}:${String(userB)}`,
      initiatedBy: userA,
    });

    expect(doc.type).toBe("direct");
    expect(doc.status).toBe("active");
    expect(doc.lastMessagePreview).toBe("");
    expect(doc.lastMessageSenderId).toBeNull();
    expect(doc.acceptedAt).toBeNull();
    expect(doc.lastMessageAt).toBeNull();
    expect(doc.deletedFor).toEqual([]);
    expect(doc.unreadCounts).toBeInstanceOf(Map);
    expect(doc.lastReadAt).toBeInstanceOf(Map);
  });

  it("enforces enum values and participant count validation", () => {
    const userA = new Types.ObjectId();

    const invalid = new Conversation({
      type: "group",
      status: "archived",
      participants: [userA],
      directKey: String(userA),
      initiatedBy: userA,
    });

    const err = invalid.validateSync();
    expect(err?.errors.type).toBeDefined();
    expect(err?.errors.status).toBeDefined();
    expect(err?.errors.participants).toBeDefined();
  });

  it("defines the compound inbox/requests index", () => {
    const indexes = Conversation.schema.indexes();
    const hasInboxIndex = indexes.some(
      ([fields]) =>
        fields.participants === 1 &&
        fields.status === 1 &&
        fields.lastMessageAt === -1 &&
        fields._id === -1,
    );

    expect(hasInboxIndex).toBe(true);
    expect(mongoose.models.Conversation).toBeDefined();
  });
});
