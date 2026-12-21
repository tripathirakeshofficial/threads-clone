import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import CommunityMember from "@/database/models/community-member.model";

const getValidationError = async (doc: { validate: () => Promise<void> }) => {
  try {
    await doc.validate();
  } catch (error) {
    return error as { errors: Record<string, { kind?: string }> };
  }

  return undefined;
};

describe("database/models/community-member.model", () => {
  it("accepts a valid membership and applies defaults", async () => {
    const communityId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const doc = new CommunityMember({ communityId, userId });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.communityId.equals(communityId)).toBe(true);
    expect(doc.userId.equals(userId)).toBe(true);
    expect(doc.role).toBe("member");
    expect(doc.status).toBe("pending");
    expect(doc.requestedAt).toBeNull();
    expect(doc.joinedAt).toBeNull();
    expect(doc.reviewedAt).toBeNull();
    expect(doc.reviewedBy).toBeNull();
  });

  it.each([
    { role: "admin", status: "active" },
    { role: "moderator", status: "active" },
    { role: "member", status: "banned" },
  ] as const)(
    "accepts role=$role with status=$status and audit fields",
    async ({ role, status }) => {
      const reviewerId = new Types.ObjectId();
      const now = new Date("2026-12-21T10:00:00.000Z");

      const doc = new CommunityMember({
        communityId: new Types.ObjectId(),
        userId: new Types.ObjectId(),
        role,
        status,
        requestedAt: now,
        joinedAt: now,
        reviewedAt: now,
        reviewedBy: reviewerId,
      });

      await expect(doc.validate()).resolves.toBeUndefined();
      expect(doc.role).toBe(role);
      expect(doc.status).toBe(status);
      expect(doc.reviewedBy?.equals(reviewerId)).toBe(true);
      expect(doc.joinedAt).toEqual(now);
    },
  );

  it("enforces required fields and role/status enums", async () => {
    const missing = await getValidationError(new CommunityMember({}));
    expect(missing?.errors.communityId?.kind).toBe("required");
    expect(missing?.errors.userId?.kind).toBe("required");

    const invalid = await getValidationError(
      new CommunityMember({
        communityId: new Types.ObjectId(),
        userId: new Types.ObjectId(),
        role: "owner",
        status: "removed",
      }),
    );
    expect(invalid?.errors.role?.kind).toBe("enum");
    expect(invalid?.errors.status?.kind).toBe("enum");
  });

  it("configures timestamps, refs, and compound indexes", () => {
    expect(CommunityMember.modelName).toBe("CommunityMember");
    expect(CommunityMember.schema.options.timestamps).toBe(true);
    expect(CommunityMember.schema.path("communityId").options).toMatchObject({
      ref: "Community",
    });
    expect(CommunityMember.schema.path("userId").options).toMatchObject({
      ref: "User",
    });
    expect(CommunityMember.schema.path("reviewedBy").options).toMatchObject({
      ref: "User",
    });

    expect(CommunityMember.schema.indexes()).toEqual(
      expect.arrayContaining([
        [
          { communityId: 1, userId: 1 },
          expect.objectContaining({ unique: true }),
        ],
        [{ userId: 1, status: 1, joinedAt: -1 }, expect.any(Object)],
        [{ communityId: 1, status: 1, joinedAt: -1 }, expect.any(Object)],
      ]),
    );
  });

  it("reuses an existing compiled model from mongoose.models", async () => {
    vi.resetModules();
    const freshMongoose = (await import("mongoose")).default;
    const previous = freshMongoose.models.CommunityMember;
    const sentinelModel = { sentinel: true };
    freshMongoose.models.CommunityMember = sentinelModel as never;

    try {
      const { default: ReusedCommunityMember } =
        await import("@/database/models/community-member.model");
      expect(ReusedCommunityMember).toBe(sentinelModel);
    } finally {
      if (previous) {
        freshMongoose.models.CommunityMember = previous;
      } else {
        delete freshMongoose.models.CommunityMember;
      }
    }
  });
});
