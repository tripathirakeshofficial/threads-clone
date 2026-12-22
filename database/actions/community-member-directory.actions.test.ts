import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  userFindOneMock,
  userSelectMock,
  userLeanMock,
  memberAggregateMock,
  memberFindOneAndUpdateMock,
  memberUpdateLeanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  userFindOneMock: vi.fn(),
  userSelectMock: vi.fn(),
  userLeanMock: vi.fn(),
  memberAggregateMock: vi.fn(),
  memberFindOneAndUpdateMock: vi.fn(),
  memberUpdateLeanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    collection: { name: "users" },
    findOne: userFindOneMock,
  },
}));

vi.mock("@/database/models/community-member.model", () => ({
  default: {
    aggregate: memberAggregateMock,
    findOneAndUpdate: memberFindOneAndUpdateMock,
  },
}));

import {
  getCommunityMemberDirectory,
  updateCommunityMemberRole,
} from "@/database/actions/community-member-directory.actions";

describe("database/actions/community-member-directory.actions", () => {
  const communityId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const memberId = new Types.ObjectId();
  const joinedAt = new Date("2026-12-15T10:00:00.000Z");

  const mockOwner = {
    _id: ownerId,
    name: "Owner Name",
    username: "owner_dev",
    image: "https://img.clerk.com/owner.png",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    userFindOneMock.mockReturnValue({ select: userSelectMock });
    userSelectMock.mockReturnValue({ lean: userLeanMock });
    memberFindOneAndUpdateMock.mockReturnValue({ lean: memberUpdateLeanMock });
  });

  it("prepends the owner on page 1 and fetches limit - 1 active members", async () => {
    userLeanMock.mockResolvedValue(mockOwner);
    memberAggregateMock.mockResolvedValue([
      {
        metadata: [{ total: 2 }],
        members: [
          {
            userId: memberId,
            name: "Member One",
            username: "member_one",
            image: "https://img.clerk.com/member.png",
            bio: "Hello",
            role: "member",
            joinedAt,
          },
        ],
      },
    ]);

    const result = await getCommunityMemberDirectory(
      communityId,
      ownerId,
      1,
      12,
    );

    expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
    expect(userFindOneMock).toHaveBeenCalledWith({ _id: ownerId });
    expect(userSelectMock).toHaveBeenCalledWith("_id name username image bio");

    const pipeline = memberAggregateMock.mock.calls[0][0];
    expect(pipeline[0]).toEqual({
      $match: {
        communityId,
        status: "active",
        userId: { $ne: ownerId },
      },
    });
    expect(pipeline[1]).toEqual({
      $lookup: {
        from: "users",
        localField: "userId",
        foreignField: "_id",
        as: "user",
      },
    });
    expect(pipeline.at(-1)).toEqual({
      $facet: {
        metadata: [{ $count: "total" }],
        members: [
          { $skip: 0 },
          { $limit: 11 },
          {
            $project: {
              _id: 0,
              userId: "$user._id",
              name: "$user.name",
              username: "$user.username",
              image: "$user.image",
              bio: "$user.bio",
              role: 1,
              joinedAt: 1,
            },
          },
        ],
      },
    });

    expect(result).toEqual({
      members: [
        {
          userId: ownerId.toString(),
          name: "Owner Name",
          username: "owner_dev",
          image: "https://img.clerk.com/owner.png",
          bio: "",
          role: "owner",
          joinedAt: null,
        },
        {
          userId: memberId.toString(),
          name: "Member One",
          username: "member_one",
          image: "https://img.clerk.com/member.png",
          bio: "Hello",
          role: "member",
          joinedAt,
        },
      ],
      total: 3,
      page: 1,
      limit: 12,
      totalPages: 1,
    });
  });

  it("omits the members facet pipeline on page 1 when limit is 1 and owner is present", async () => {
    userLeanMock.mockResolvedValue(mockOwner);
    memberAggregateMock.mockResolvedValue([{ metadata: [{ total: 4 }] }]);

    const result = await getCommunityMemberDirectory(
      communityId,
      ownerId,
      1,
      1,
    );

    const pipeline = memberAggregateMock.mock.calls[0][0];
    expect(pipeline.at(-1)).toEqual({
      $facet: {
        metadata: [{ $count: "total" }],
      },
    });
    expect(result).toEqual({
      members: [
        {
          userId: ownerId.toString(),
          name: "Owner Name",
          username: "owner_dev",
          image: "https://img.clerk.com/owner.png",
          bio: "",
          role: "owner",
          joinedAt: null,
        },
      ],
      total: 5,
      page: 1,
      limit: 1,
      totalPages: 5,
    });
  });

  it("offsets skip by 1 on page 2+ when owner is present and does not prepend owner", async () => {
    userLeanMock.mockResolvedValue(mockOwner);
    memberAggregateMock.mockResolvedValue([
      {
        metadata: [{ total: 15 }],
        members: [
          {
            userId: memberId,
            name: "Page Two Member",
            username: "p2_member",
            image: "",
            role: "moderator",
            joinedAt: null,
          },
        ],
      },
    ]);

    const result = await getCommunityMemberDirectory(
      communityId,
      ownerId,
      2,
      10,
    );

    const pipeline = memberAggregateMock.mock.calls[0][0];
    expect(pipeline.at(-1).$facet.members.slice(0, 2)).toEqual([
      { $skip: 9 },
      { $limit: 10 },
    ]);
    expect(result.members).toEqual([
      {
        userId: memberId.toString(),
        name: "Page Two Member",
        username: "p2_member",
        image: "",
        bio: "",
        role: "moderator",
        joinedAt: null,
      },
    ]);
    expect(result.total).toBe(16);
    expect(result.totalPages).toBe(2);
  });

  it("strips leading @, escapes regex search terms, and handles non-matching owner", async () => {
    userLeanMock.mockResolvedValue(null);
    memberAggregateMock.mockResolvedValue([
      {
        metadata: [{ total: 1 }],
        members: [
          {
            userId: memberId,
            name: "C++ Dev",
            username: "cpp_dev",
            image: "",
            bio: "Systems",
            role: "admin",
            joinedAt,
          },
        ],
      },
    ]);

    const result = await getCommunityMemberDirectory(
      communityId,
      ownerId,
      2,
      10,
      "  @c++_dev  ",
    );

    expect(userFindOneMock).toHaveBeenCalledWith({
      _id: ownerId,
      $or: [
        { name: { $regex: "c\\+\\+_dev", $options: "i" } },
        { username: { $regex: "c\\+\\+_dev", $options: "i" } },
      ],
    });

    const pipeline = memberAggregateMock.mock.calls[0][0];
    expect(pipeline[3]).toEqual({
      $match: {
        $or: [
          { "user.name": { $regex: "c\\+\\+_dev", $options: "i" } },
          { "user.username": { $regex: "c\\+\\+_dev", $options: "i" } },
        ],
      },
    });
    expect(pipeline.at(-1).$facet.members.slice(0, 2)).toEqual([
      { $skip: 10 },
      { $limit: 10 },
    ]);
    expect(result.total).toBe(1);
    expect(result.members).toHaveLength(1);
  });

  it("normalizes non-finite and out-of-range pagination and handles empty aggregation results", async () => {
    userLeanMock.mockResolvedValue(null);
    memberAggregateMock.mockResolvedValue([]);

    const nonFinite = await getCommunityMemberDirectory(
      communityId,
      ownerId,
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(nonFinite).toEqual({
      members: [],
      total: 0,
      page: 1,
      limit: 12,
      totalPages: 0,
    });

    const clamped = await getCommunityMemberDirectory(
      communityId,
      ownerId,
      5000,
      200,
    );
    expect(clamped).toMatchObject({
      page: 1000,
      limit: 50,
    });
  });

  describe("updateCommunityMemberRole", () => {
    it("updates an active member's role with validators enabled", async () => {
      const updated = {
        communityId,
        userId: memberId,
        status: "active",
        role: "moderator",
      };
      memberUpdateLeanMock.mockResolvedValue(updated);

      const result = await updateCommunityMemberRole(
        communityId,
        memberId,
        "moderator",
      );

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(memberFindOneAndUpdateMock).toHaveBeenCalledWith(
        {
          communityId,
          userId: memberId,
          status: "active",
        },
        {
          $set: { role: "moderator" },
        },
        {
          new: true,
          runValidators: true,
        },
      );
      expect(result).toEqual(updated);
    });
  });
});
