import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  userFindByIdMock,
  userFindByIdAndUpdateMock,
  userFindMock,
  followFindMock,
  followExistsMock,
  userSelectMock,
  userLeanMock,
  followSelectMock,
  followLeanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  userFindByIdMock: vi.fn(),
  userFindByIdAndUpdateMock: vi.fn(),
  userFindMock: vi.fn(),
  followFindMock: vi.fn(),
  followExistsMock: vi.fn(),
  userSelectMock: vi.fn(),
  userLeanMock: vi.fn(),
  followSelectMock: vi.fn(),
  followLeanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findById: userFindByIdMock,
    findByIdAndUpdate: userFindByIdAndUpdateMock,
    find: userFindMock,
  },
}));

vi.mock("@/database/models/follow.model", () => ({
  default: {
    find: followFindMock,
    exists: followExistsMock,
  },
}));

import {
  canUserReplyToThread,
  filterAllowedMentions,
  getUserContentPreferences,
  getUserInteractionControls,
  getUserNotificationPreferences,
  updateUserContentPreferences,
  updateUserInteractionControls,
  updateUserNotificationPreferences,
} from "@/database/actions/settings.actions";

describe("database/actions/settings.actions", () => {
  const userId = new Types.ObjectId();
  const aliceId = new Types.ObjectId();
  const bobId = new Types.ObjectId();
  const charlieId = new Types.ObjectId();
  const daveId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);

    userFindByIdMock.mockReturnValue({ select: userSelectMock });
    userFindByIdAndUpdateMock.mockReturnValue({ select: userSelectMock });
    userFindMock.mockReturnValue({ select: userSelectMock });
    userSelectMock.mockReturnValue({ lean: userLeanMock });

    followFindMock.mockReturnValue({ select: followSelectMock });
    followSelectMock.mockReturnValue({ lean: followLeanMock });
  });

  describe("getUserInteractionControls", () => {
    it("returns null when the user does not exist", async () => {
      userLeanMock.mockResolvedValueOnce(null);

      const result = await getUserInteractionControls(userId.toString());

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(userFindByIdMock).toHaveBeenCalledWith(userId);
      expect(userSelectMock).toHaveBeenCalledWith(
        "allowMentions defaultReplyAudience hideCounts",
      );
      expect(result).toBeNull();
    });

    it("returns normalized controls with defaults for missing fields", async () => {
      userLeanMock.mockResolvedValueOnce({});

      const result = await getUserInteractionControls(userId);

      expect(result).toEqual({
        allowMentions: "everyone",
        defaultReplyAudience: "everyone",
        hideCounts: false,
      });
    });
  });

  describe("updateUserInteractionControls", () => {
    it("returns null when the user does not exist", async () => {
      userLeanMock.mockResolvedValueOnce(null);

      const result = await updateUserInteractionControls(userId, {
        hideCounts: true,
      });

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(
        userId,
        { $set: { hideCounts: true } },
        { new: true, runValidators: true },
      );
      expect(result).toBeNull();
    });

    it("updates only defined fields and returns normalized controls", async () => {
      userLeanMock.mockResolvedValueOnce({
        allowMentions: "none",
        defaultReplyAudience: "mentioned",
        hideCounts: true,
      });

      const result = await updateUserInteractionControls(userId.toString(), {
        allowMentions: "none",
        defaultReplyAudience: undefined,
        hideCounts: true,
      });

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(
        userId,
        { $set: { allowMentions: "none", hideCounts: true } },
        { new: true, runValidators: true },
      );
      expect(result).toEqual({
        allowMentions: "none",
        defaultReplyAudience: "mentioned",
        hideCounts: true,
      });
    });

    it("updates defaultReplyAudience when provided", async () => {
      userLeanMock.mockResolvedValueOnce({
        allowMentions: "everyone",
        defaultReplyAudience: "following",
        hideCounts: false,
      });

      const result = await updateUserInteractionControls(userId, {
        defaultReplyAudience: "following",
      });

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(
        userId,
        { $set: { defaultReplyAudience: "following" } },
        { new: true, runValidators: true },
      );
      expect(result).toEqual({
        allowMentions: "everyone",
        defaultReplyAudience: "following",
        hideCounts: false,
      });
    });
  });

  describe("getUserNotificationPreferences", () => {
    it("returns null when the user does not exist", async () => {
      userLeanMock.mockResolvedValueOnce(null);

      const result = await getUserNotificationPreferences(userId.toString());

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(userFindByIdMock).toHaveBeenCalledWith(userId);
      expect(userSelectMock).toHaveBeenCalledWith("notificationPreferences");
      expect(result).toBeNull();
    });

    it("returns normalized defaults when notificationPreferences is missing", async () => {
      userLeanMock.mockResolvedValueOnce({});

      const result = await getUserNotificationPreferences(userId);

      expect(result).toEqual({
        pauseAll: false,
        follows: true,
        followRequests: true,
        likes: true,
        replies: true,
        mentions: true,
        communities: true,
        messages: true,
      });
    });

    it("returns stored notification preference values", async () => {
      userLeanMock.mockResolvedValueOnce({
        notificationPreferences: {
          pauseAll: true,
          follows: false,
          followRequests: true,
          likes: false,
          replies: true,
          mentions: false,
          communities: false,
          messages: true,
        },
      });

      const result = await getUserNotificationPreferences(userId);

      expect(result).toEqual({
        pauseAll: true,
        follows: false,
        followRequests: true,
        likes: false,
        replies: true,
        mentions: false,
        communities: false,
        messages: true,
      });
    });
  });

  describe("updateUserNotificationPreferences", () => {
    it("returns null when the user does not exist", async () => {
      userLeanMock.mockResolvedValueOnce(null);

      const result = await updateUserNotificationPreferences(userId, {
        pauseAll: true,
      });

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(
        userId,
        { $set: { "notificationPreferences.pauseAll": true } },
        { new: true, runValidators: true },
      );
      expect(result).toBeNull();
    });

    it("updates all provided notification preference fields and returns normalized state", async () => {
      userLeanMock.mockResolvedValueOnce({
        notificationPreferences: {
          pauseAll: false,
          follows: false,
          followRequests: false,
          likes: false,
          replies: false,
          mentions: false,
          communities: false,
          messages: false,
        },
      });

      const result = await updateUserNotificationPreferences(
        userId.toString(),
        {
          pauseAll: false,
          follows: false,
          followRequests: false,
          likes: false,
          replies: false,
          mentions: false,
          communities: false,
          messages: false,
        },
      );

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(
        userId,
        {
          $set: {
            "notificationPreferences.pauseAll": false,
            "notificationPreferences.follows": false,
            "notificationPreferences.followRequests": false,
            "notificationPreferences.likes": false,
            "notificationPreferences.replies": false,
            "notificationPreferences.mentions": false,
            "notificationPreferences.communities": false,
            "notificationPreferences.messages": false,
          },
        },
        { new: true, runValidators: true },
      );
      expect(result).toEqual({
        pauseAll: false,
        follows: false,
        followRequests: false,
        likes: false,
        replies: false,
        mentions: false,
        communities: false,
        messages: false,
      });
    });
  });

  describe("getUserContentPreferences", () => {
    it("returns null when the user does not exist", async () => {
      userLeanMock.mockResolvedValueOnce(null);

      const result = await getUserContentPreferences(userId.toString());

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(userFindByIdMock).toHaveBeenCalledWith(userId);
      expect(userSelectMock).toHaveBeenCalledWith("contentPreferences");
      expect(result).toBeNull();
    });

    it("returns normalized defaults when contentPreferences is missing", async () => {
      userLeanMock.mockResolvedValueOnce({});

      const result = await getUserContentPreferences(userId);

      expect(result).toEqual({
        defaultFeed: "for_you",
        hideSensitiveMedia: false,
        hiddenWords: [],
      });
    });

    it("returns stored content preferences", async () => {
      userLeanMock.mockResolvedValueOnce({
        contentPreferences: {
          defaultFeed: "following",
          hideSensitiveMedia: true,
          hiddenWords: ["spoiler", "crypto"],
        },
      });

      const result = await getUserContentPreferences(userId);

      expect(result).toEqual({
        defaultFeed: "following",
        hideSensitiveMedia: true,
        hiddenWords: ["spoiler", "crypto"],
      });
    });
  });

  describe("updateUserContentPreferences", () => {
    it("returns null when the user does not exist", async () => {
      userLeanMock.mockResolvedValueOnce(null);

      const result = await updateUserContentPreferences(userId, {
        defaultFeed: "following",
      });

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(
        userId,
        { $set: { "contentPreferences.defaultFeed": "following" } },
        { new: true, runValidators: true },
      );
      expect(result).toBeNull();
    });

    it("updates provided content preference fields and returns normalized state", async () => {
      userLeanMock.mockResolvedValueOnce({
        contentPreferences: {
          defaultFeed: "following",
          hideSensitiveMedia: true,
          hiddenWords: ["spoiler"],
        },
      });

      const result = await updateUserContentPreferences(userId.toString(), {
        defaultFeed: "following",
        hideSensitiveMedia: true,
        hiddenWords: ["spoiler"],
      });

      expect(userFindByIdAndUpdateMock).toHaveBeenCalledWith(
        userId,
        {
          $set: {
            "contentPreferences.defaultFeed": "following",
            "contentPreferences.hideSensitiveMedia": true,
            "contentPreferences.hiddenWords": ["spoiler"],
          },
        },
        { new: true, runValidators: true },
      );
      expect(result).toEqual({
        defaultFeed: "following",
        hideSensitiveMedia: true,
        hiddenWords: ["spoiler"],
      });
    });
  });

  describe("filterAllowedMentions", () => {
    it("returns [] without connecting when no valid usernames are provided", async () => {
      expect(await filterAllowedMentions(userId, [])).toEqual([]);
      expect(await filterAllowedMentions(userId, ["  ", ""])).toEqual([]);
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
    });

    it("returns [] when no matching users exist in the database", async () => {
      userLeanMock.mockResolvedValueOnce([]);

      const result = await filterAllowedMentions(userId, ["ghost"]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual([]);
    });

    it("skips Follow.find when no target uses the following policy and defaults missing allowMentions to everyone", async () => {
      userLeanMock.mockResolvedValueOnce([
        { _id: aliceId, username: "alice" },
        { _id: charlieId, username: "charlie", allowMentions: "none" },
      ]);

      const result = await filterAllowedMentions(userId, ["alice", "charlie"]);

      expect(followFindMock).not.toHaveBeenCalled();
      expect(result).toEqual(["alice"]);
    });

    it("applies self, everyone, none, and following (followed vs not followed) mention policies", async () => {
      userLeanMock.mockResolvedValueOnce([
        { _id: userId, username: "rakesh", allowMentions: "none" },
        { _id: aliceId, username: "alice", allowMentions: "everyone" },
        { _id: bobId, username: "bob", allowMentions: "following" },
        { _id: daveId, username: "dave", allowMentions: "following" },
        { _id: charlieId, username: "charlie", allowMentions: "none" },
      ]);
      followLeanMock.mockResolvedValueOnce([{ follower: bobId }]);

      const result = await filterAllowedMentions(userId, [
        " Rakesh ",
        "ALICE",
        "bob",
        "dave",
        "charlie",
        "alice",
      ]);

      expect(followFindMock).toHaveBeenCalledWith({
        follower: { $in: [bobId, daveId] },
        following: userId,
        status: "active",
      });
      expect(result).toEqual(["rakesh", "alice", "bob"]);
    });
  });

  describe("canUserReplyToThread", () => {
    it("allows replies when audience is everyone, omitted, or threadAuthorId is null", async () => {
      expect(
        await canUserReplyToThread({
          viewerId: aliceId,
          threadAuthorId: userId,
        }),
      ).toEqual({ allowed: true });

      expect(
        await canUserReplyToThread({
          viewerId: aliceId,
          threadAuthorId: userId,
          replyAudience: "everyone",
        }),
      ).toEqual({ allowed: true });

      expect(
        await canUserReplyToThread({
          viewerId: null,
          threadAuthorId: null,
          replyAudience: "following",
        }),
      ).toEqual({ allowed: true });
    });

    it("always allows the thread author to reply to their own thread", async () => {
      const result = await canUserReplyToThread({
        viewerId: userId.toString(),
        viewerUsername: "rakesh",
        threadAuthorId: userId,
        threadAuthorUsername: "rakesh",
        replyAudience: "following",
      });

      expect(result).toEqual({ allowed: true });
      expect(followExistsMock).not.toHaveBeenCalled();
    });

    it("enforces mentioned replyAudience including missing mentions or viewerUsername", async () => {
      expect(
        await canUserReplyToThread({
          viewerId: aliceId,
          viewerUsername: " Alice ",
          threadAuthorId: userId,
          threadAuthorUsername: "rakesh",
          replyAudience: "mentioned",
          mentions: ["bob", "alice"],
        }),
      ).toEqual({ allowed: true });

      expect(
        await canUserReplyToThread({
          viewerId: null,
          viewerUsername: null,
          threadAuthorId: userId,
          replyAudience: "mentioned",
        }),
      ).toEqual({
        allowed: false,
        reason: "Only people mentioned by the author can reply.",
      });
    });

    it("enforces following replyAudience for guests and authenticated viewers", async () => {
      expect(
        await canUserReplyToThread({
          viewerId: null,
          threadAuthorId: userId,
          threadAuthorUsername: "rakesh",
          replyAudience: "following",
        }),
      ).toEqual({
        allowed: false,
        reason: "Only people @rakesh follows can reply.",
      });

      followExistsMock.mockResolvedValueOnce({ _id: new Types.ObjectId() });
      expect(
        await canUserReplyToThread({
          viewerId: aliceId,
          viewerUsername: "alice",
          threadAuthorId: userId,
          threadAuthorUsername: "rakesh",
          replyAudience: "following",
        }),
      ).toEqual({ allowed: true });

      expect(followExistsMock).toHaveBeenCalledWith({
        follower: userId,
        following: aliceId,
        status: "active",
      });

      followExistsMock.mockResolvedValueOnce(null);
      expect(
        await canUserReplyToThread({
          viewerId: bobId,
          threadAuthorId: userId,
          threadAuthorUsername: "rakesh",
          replyAudience: "following",
        }),
      ).toEqual({
        allowed: false,
        reason: "Only people @rakesh follows can reply.",
      });
    });
  });
});
