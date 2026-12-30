import mongoose, { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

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
    expect(doc.isGroup).toBe(false);
    expect(doc.status).toBe("active");
    expect(doc.lastMessagePreview).toBe("");
    expect(doc.lastMessageSenderId).toBeNull();
    expect(doc.acceptedAt).toBeNull();
    expect(doc.lastMessageAt).toBeNull();
    expect(doc.deletedFor).toEqual([]);
    expect(doc.unreadCounts).toBeInstanceOf(Map);
    expect(doc.lastReadAt).toBeInstanceOf(Map);
  });

  it("enforces enum values and participant count validation for direct and group chats", async () => {
    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();

    const invalidEnums = new Conversation({
      type: "broadcast",
      status: "archived",
      participants: [userA, userB],
      directKey: String(userA),
      initiatedBy: userA,
    });

    const enumErr = invalidEnums.validateSync();
    expect(enumErr?.errors.type).toBeDefined();
    expect(enumErr?.errors.status).toBeDefined();

    // Valid direct conversation (exactly 2 participants)
    const validDirect = new Conversation({
      type: "direct",
      isGroup: false,
      status: "active",
      participants: [userA, userB],
      directKey: `${String(userA)}:${String(userB)}`,
      initiatedBy: userA,
    });
    await expect(validDirect.validate()).resolves.toBeUndefined();

    // Invalid direct conversation (1 participant)
    const invalidDirectParticipants = new Conversation({
      type: "direct",
      isGroup: false,
      status: "active",
      participants: [userA],
      directKey: String(userA),
      initiatedBy: userA,
    });
    await expect(invalidDirectParticipants.validate()).rejects.toThrow();

    // Valid group conversation (type === "group" with >= 1 participant)
    const validGroup = new Conversation({
      type: "group",
      isGroup: false,
      status: "active",
      participants: [userA],
      initiatedBy: userA,
    });
    await expect(validGroup.validate()).resolves.toBeUndefined();

    // Invalid group conversation (0 participants)
    const invalidGroupParticipants = new Conversation({
      type: "group",
      isGroup: true,
      status: "active",
      participants: [],
      initiatedBy: userA,
    });
    await expect(invalidGroupParticipants.validate()).rejects.toThrow();
  });

  it("defines the compound inbox/requests index and re-registers in non-production", async () => {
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

    vi.resetModules();
    const reloaded = await import("@/database/models/conversation.model");
    expect(reloaded.default.modelName).toBe("Conversation");
  });
});
