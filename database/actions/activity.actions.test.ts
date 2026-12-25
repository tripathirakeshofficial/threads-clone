import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  userFindByIdMock,
  userFindMock,
  userUpdateOneMock,
  followFindMock,
  threadFindMock,
  likeFindMock,
  communityFindMock,
  communityMemberFindMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  userFindByIdMock: vi.fn(),
  userFindMock: vi.fn(),
  userUpdateOneMock: vi.fn(),
  followFindMock: vi.fn(),
  threadFindMock: vi.fn(),
  likeFindMock: vi.fn(),
  communityFindMock: vi.fn(),
  communityMemberFindMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findById: userFindByIdMock,
    find: userFindMock,
    updateOne: userUpdateOneMock,
  },
}));

vi.mock("@/database/models/follow.model", () => ({
  default: {
    find: followFindMock,
  },
}));

vi.mock("@/database/models/thread.model", () => ({
  default: {
    find: threadFindMock,
  },
}));

vi.mock("@/database/models/like.model", () => ({
  default: {
    find: likeFindMock,
  },
}));

vi.mock("@/database/models/community.model", () => ({
  default: {
    find: communityFindMock,
  },
}));

vi.mock("@/database/models/community-member.model", () => ({
  default: {
    find: communityMemberFindMock,
  },
}));

import {
  getActivityFeed,
  getUnreadActivityCount,
  markActivityAsRead,
  markActivityItemAsRead,
} from "@/database/actions/activity.actions";

const makeLeanChain = <T>(result: T) => ({
  select: vi.fn().mockReturnThis(),
  sort: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(result),
});

describe("database/actions/activity.actions", () => {
  const userId = new Types.ObjectId();
  const actorId = new Types.ObjectId();
  const missingActorId = new Types.ObjectId();
  const followId = new Types.ObjectId();
  const threadId = new Types.ObjectId();
  const replyId = new Types.ObjectId();
  const mentionId = new Types.ObjectId();
  const likeId = new Types.ObjectId();
  const commId = new Types.ObjectId();
  const modCommId = new Types.ObjectId();
  const commReqId = new Types.ObjectId();
  const commApprovedId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    followFindMock.mockReturnValue(makeLeanChain([]));
    threadFindMock.mockReturnValue(makeLeanChain([]));
    likeFindMock.mockReturnValue(makeLeanChain([]));
    communityFindMock.mockReturnValue(makeLeanChain([]));
    communityMemberFindMock.mockReturnValue(makeLeanChain([]));
  });

  it("returns empty feed when current user is not found (and accepts string ObjectId)", async () => {
    userFindByIdMock.mockReturnValueOnce(makeLeanChain(null));

    const result = await getActivityFeed(String(userId));

    expect(result).toEqual({ items: [], nextCursor: null, hasMore: false });
    expect(followFindMock).not.toHaveBeenCalled();
  });

  it("queries Follow with `following`, maps pending/active follows, falls back avatar, and skips missing actors", async () => {
    const t1 = new Date("2026-12-20T10:00:00.000Z");
    const t2 = new Date("2026-12-20T09:00:00.000Z");

    userFindByIdMock.mockReturnValueOnce(
      makeLeanChain({ _id: userId, username: "alice" }),
    );
    followFindMock.mockReturnValueOnce(
      makeLeanChain([
        { _id: followId, follower: actorId, status: "pending", createdAt: t1 },
        {
          _id: new Types.ObjectId(),
          follower: actorId,
          status: "active",
          createdAt: t2,
        },
        {
          _id: new Types.ObjectId(),
          follower: missingActorId,
          status: "active",
          createdAt: t2,
        },
      ]),
    );
    userFindMock.mockReturnValueOnce(
      makeLeanChain([
        {
          _id: actorId,
          username: "tedbingnew",
          name: "Ted Bing",
          image: "",
        },
      ]),
    );

    const result = await getActivityFeed(userId, { filter: "follows" });

    expect(followFindMock).toHaveBeenCalledWith({
      following: userId,
      status: { $in: ["pending", "active"] },
    });
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      id: `follow:${String(followId)}`,
      type: "follow_request",
      targetUrl: "/@tedbingnew",
      actor: { image: "/assets/user.svg" },
      followContext: { followerId: String(actorId) },
    });
    expect(result.items[1]).toMatchObject({
      type: "follow_accepted",
    });
    expect(result.items[1].followContext).toBeUndefined();
  });

  it("maps likes and replies on user threads, truncates long previewText, and skips missing actors/parents", async () => {
    const longText = "a".repeat(160);
    const tLike = new Date("2026-12-21T10:00:00.000Z");
    const tReply = new Date("2026-12-21T11:00:00.000Z");

    userFindByIdMock.mockReturnValueOnce(
      makeLeanChain({ _id: userId, username: "alice" }),
    );

    // 1) userThreads, 2) replies
    threadFindMock
      .mockReturnValueOnce(
        makeLeanChain([
          {
            _id: threadId,
            publicId: "pub_thread",
            text: longText,
            author: userId,
            createdAt: tLike,
          },
        ]),
      )
      .mockReturnValueOnce(
        makeLeanChain([
          {
            _id: replyId,
            publicId: "pub_reply",
            text: "Great point!",
            author: actorId,
            parentId: threadId,
            createdAt: tReply,
          },
          {
            _id: new Types.ObjectId(),
            publicId: "pub_orphan",
            text: "Orphan",
            author: actorId,
            parentId: null,
            createdAt: tReply,
          },
        ]),
      );

    likeFindMock.mockReturnValueOnce(
      makeLeanChain([
        { _id: likeId, user: actorId, thread: threadId, createdAt: tLike },
        {
          _id: new Types.ObjectId(),
          user: missingActorId,
          thread: threadId,
          createdAt: tLike,
        },
      ]),
    );

    // actors for likes, actors for replies
    userFindMock
      .mockReturnValueOnce(
        makeLeanChain([
          {
            _id: actorId,
            username: "bob",
            name: "Bob",
            image: "/bob.png",
          },
        ]),
      )
      .mockReturnValueOnce(
        makeLeanChain([
          {
            _id: actorId,
            username: "bob",
            name: "Bob",
            image: "/bob.png",
          },
        ]),
      );

    const result = await getActivityFeed(userId, { filter: "all" });

    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      id: `reply:${String(replyId)}`,
      type: "reply",
      targetUrl: "/@alice/thread/pub_thread",
      previewText: "Great point!",
    });
    expect(result.items[1]).toMatchObject({
      id: `like:${String(likeId)}`,
      type: "like",
      targetUrl: "/@alice/thread/pub_thread",
    });
    expect(result.items[1].previewText?.endsWith("…")).toBe(true);
    expect(result.items[1].previewText?.length).toBe(140);
  });

  it("maps mentions and skips missing mention authors", async () => {
    const tMention = new Date("2026-12-22T10:00:00.000Z");

    userFindByIdMock.mockReturnValueOnce(
      makeLeanChain({ _id: userId, username: "alice" }),
    );
    threadFindMock.mockReturnValueOnce(
      makeLeanChain([
        {
          _id: mentionId,
          publicId: "pub_mention",
          text: "Hey @alice check this out",
          author: actorId,
          createdAt: tMention,
        },
        {
          _id: new Types.ObjectId(),
          publicId: "pub_missing",
          text: "Hey @alice",
          author: missingActorId,
          createdAt: tMention,
        },
      ]),
    );
    userFindMock.mockReturnValueOnce(
      makeLeanChain([
        {
          _id: actorId,
          username: "charlie",
          name: "Charlie",
          image: "/charlie.png",
        },
      ]),
    );

    const result = await getActivityFeed(userId, { filter: "mentions" });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: `mention:${String(mentionId)}`,
      type: "mention",
      targetUrl: "/@charlie/thread/pub_mention",
      previewText: "Hey @alice check this out",
    });
  });

  it("maps community join requests and approved memberships with cursor pagination", async () => {
    const cursorIso = "2026-12-23T12:00:00.000Z";
    const tReq = new Date("2026-12-23T11:00:00.000Z");
    const tApproved = new Date("2026-12-23T10:00:00.000Z");

    userFindByIdMock.mockReturnValueOnce(
      makeLeanChain({ _id: userId, username: "alice" }),
    );

    // 1) ownedCommunities, 2) managedComms, 3) approved comms
    communityFindMock
      .mockReturnValueOnce(
        makeLeanChain([
          { _id: commId, publicId: "devs", name: "Devs", ownerId: userId },
        ]),
      )
      .mockReturnValueOnce(
        makeLeanChain([
          { _id: commId, publicId: "devs", name: "Devs", ownerId: userId },
          {
            _id: modCommId,
            publicId: "mods",
            name: "Mods",
            ownerId: actorId,
          },
        ]),
      )
      .mockReturnValueOnce(
        makeLeanChain([
          {
            _id: modCommId,
            publicId: "mods",
            name: "Mods",
            ownerId: actorId,
          },
        ]),
      );

    // 1) modMemberships, 2) pendingRequests, 3) approvedMemberships
    communityMemberFindMock
      .mockReturnValueOnce(makeLeanChain([{ communityId: modCommId }]))
      .mockReturnValueOnce(
        makeLeanChain([
          {
            _id: commReqId,
            communityId: commId,
            userId: actorId,
            role: "member",
            status: "pending",
            createdAt: tReq,
            updatedAt: tReq,
          },
          {
            _id: new Types.ObjectId(),
            communityId: commId,
            userId: missingActorId,
            role: "member",
            status: "pending",
            createdAt: tReq,
            updatedAt: tReq,
          },
        ]),
      )
      .mockReturnValueOnce(
        makeLeanChain([
          {
            _id: commApprovedId,
            communityId: modCommId,
            userId,
            role: "member",
            status: "active",
            createdAt: tApproved,
            updatedAt: tApproved,
          },
          {
            _id: new Types.ObjectId(),
            communityId: new Types.ObjectId(),
            userId,
            role: "member",
            status: "active",
            createdAt: tApproved,
            updatedAt: tApproved,
          },
        ]),
      );

    // 1) pending request actors, 2) approved community owners
    userFindMock
      .mockReturnValueOnce(
        makeLeanChain([
          { _id: actorId, username: "bob", name: "Bob", image: "/bob.png" },
        ]),
      )
      .mockReturnValueOnce(
        makeLeanChain([
          { _id: actorId, username: "bob", name: "Bob", image: "/bob.png" },
        ]),
      );

    const result = await getActivityFeed(userId, {
      filter: "communities",
      cursor: cursorIso,
      limit: 1,
    });

    expect(result.hasMore).toBe(true);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: `community_request:${String(commReqId)}`,
      type: "community_request",
      targetUrl: "/communities/devs",
      community: { id: String(commId), publicId: "devs", name: "Devs" },
      communityRequestContext: {
        communityId: String(commId),
        requesterId: String(actorId),
      },
    });
    expect(result.nextCursor).toBe(tReq.toISOString());
  });

  it("returns 0 unread count when user is not found", async () => {
    userFindByIdMock.mockReturnValueOnce(makeLeanChain(null));

    expect(await getUnreadActivityCount(userId)).toBe(0);
  });

  it("counts only activity items not in readActivityIds", async () => {
    const createdAt = new Date("2026-12-20T10:00:00.000Z");
    const secondFollowId = new Types.ObjectId();

    userFindByIdMock
      .mockReturnValueOnce(
        makeLeanChain({ readActivityIds: [`follow:${String(followId)}`] }),
      )
      .mockReturnValueOnce(makeLeanChain({ _id: userId, username: "alice" }));

    followFindMock.mockReturnValueOnce(
      makeLeanChain([
        { _id: followId, follower: actorId, status: "active", createdAt },
        {
          _id: secondFollowId,
          follower: actorId,
          status: "pending",
          createdAt,
        },
      ]),
    );
    userFindMock.mockReturnValueOnce(
      makeLeanChain([
        {
          _id: actorId,
          username: "tedbingnew",
          name: "Ted Bing",
          image: "/assets/user.svg",
        },
      ]),
    );

    const count = await getUnreadActivityCount(userId);
    expect(count).toBe(1);
  });

  it("marks a single activity item as read and returns the updated unread count", async () => {
    userUpdateOneMock.mockResolvedValueOnce({ acknowledged: true });
    userFindByIdMock
      .mockReturnValueOnce(makeLeanChain({ readActivityIds: ["reply:1"] }))
      .mockReturnValueOnce(makeLeanChain({ _id: userId, username: "alice" }));
    followFindMock.mockReturnValueOnce(makeLeanChain([]));

    const unreadCount = await markActivityItemAsRead(userId, "reply:1");

    expect(userUpdateOneMock).toHaveBeenCalledWith(
      { _id: userId },
      { $addToSet: { readActivityIds: "reply:1" } },
    );
    expect(unreadCount).toBe(0);
  });

  it("marks all current activity items as read (and omits $addToSet when feed is empty)", async () => {
    const createdAt = new Date("2026-12-20T10:00:00.000Z");
    userFindByIdMock.mockReturnValueOnce(
      makeLeanChain({ _id: userId, username: "alice" }),
    );
    followFindMock.mockReturnValueOnce(
      makeLeanChain([
        { _id: followId, follower: actorId, status: "active", createdAt },
      ]),
    );
    userFindMock.mockReturnValueOnce(
      makeLeanChain([
        {
          _id: actorId,
          username: "tedbingnew",
          name: "Ted Bing",
          image: "/assets/user.svg",
        },
      ]),
    );
    userUpdateOneMock.mockResolvedValueOnce({ acknowledged: true });

    const now = await markActivityAsRead(userId);

    expect(now).toBeInstanceOf(Date);
    expect(userUpdateOneMock).toHaveBeenCalledWith(
      { _id: userId },
      {
        $set: { lastCheckedActivityAt: now },
        $addToSet: {
          readActivityIds: { $each: [`follow:${String(followId)}`] },
        },
      },
    );

    // Empty feed case
    userFindByIdMock.mockReturnValueOnce(
      makeLeanChain({ _id: userId, username: "alice" }),
    );
    followFindMock.mockReturnValueOnce(makeLeanChain([]));
    userUpdateOneMock.mockResolvedValueOnce({ acknowledged: true });

    const nowEmpty = await markActivityAsRead(userId);
    expect(userUpdateOneMock).toHaveBeenLastCalledWith(
      { _id: userId },
      { $set: { lastCheckedActivityAt: nowEmpty } },
    );
  });
});
