import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  getUserByClerkIdMock,
  getThreadByIdMock,
  getThreadAncestorsMock,
  createThreadInDbMock,
  deleteThreadInDbMock,
  getPaginatedFeedThreadsMock,
  getPaginatedCommunityThreadsMock,
  filterAllowedMentionsMock,
  canUserReplyToThreadMock,
  buildThreadCardDataMock,
  getCommunityByIdMock,
  getCommunityMembershipMock,
  deleteFilesMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getThreadByIdMock: vi.fn(),
  getThreadAncestorsMock: vi.fn(),
  createThreadInDbMock: vi.fn(),
  deleteThreadInDbMock: vi.fn(),
  getPaginatedFeedThreadsMock: vi.fn(),
  getPaginatedCommunityThreadsMock: vi.fn(),
  filterAllowedMentionsMock: vi.fn(),
  canUserReplyToThreadMock: vi.fn(),
  buildThreadCardDataMock: vi.fn(),
  getCommunityByIdMock: vi.fn(),
  getCommunityMembershipMock: vi.fn(),
  deleteFilesMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
}));

vi.mock("@/database/actions/settings.actions", () => ({
  filterAllowedMentions: filterAllowedMentionsMock,
  canUserReplyToThread: canUserReplyToThreadMock,
}));

vi.mock("@/database/actions/thread.actions", () => ({
  getThreadById: getThreadByIdMock,
  getThreadAncestors: getThreadAncestorsMock,
  createThread: createThreadInDbMock,
  deleteThread: deleteThreadInDbMock,
  getPaginatedFeedThreads: getPaginatedFeedThreadsMock,
  getPaginatedCommunityThreads: getPaginatedCommunityThreadsMock,
}));

vi.mock("@/lib/utils/thread.utils", () => ({
  buildThreadCardData: buildThreadCardDataMock,
}));

vi.mock("@/database/actions/community.actions", () => ({
  getCommunityById: getCommunityByIdMock,
}));

vi.mock("@/database/actions/community-membership.actions", () => ({
  getCommunityMembership: getCommunityMembershipMock,
}));

vi.mock("uploadthing/server", () => ({
  UTApi: class {
    deleteFiles = deleteFilesMock;
  },
}));

import {
  createThread,
  deleteThread,
  fetchMoreCommunityThreads,
  fetchMoreFeedThreads,
} from "@/lib/actions/thread.actions";

describe("lib/actions/thread.actions", () => {
  const userId = new Types.ObjectId();
  const otherUserId = new Types.ObjectId();
  const threadId = new Types.ObjectId();
  const parentThreadId = new Types.ObjectId();
  const quotedThreadId = new Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();
    filterAllowedMentionsMock.mockResolvedValue([]);
    canUserReplyToThreadMock.mockResolvedValue({ allowed: true });
    getThreadAncestorsMock.mockResolvedValue([]);
  });

  describe("createThread", () => {
    it("rejects unauthenticated users", async () => {
      authMock.mockResolvedValue({ userId: null });

      const result = await createThread({ text: "Hello world" });

      expect(result).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects invalid thread payloads", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      const result = await createThread({ text: "   " });

      expect(result).toEqual({
        success: false,
        message: "Thread must include text or at least one image",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects when user profile is not found", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue(null);

      const result = await createThread({ text: "Hello" });

      expect(result).toEqual({
        success: false,
        message: "User profile not found. Please complete onboarding.",
      });
      expect(createThreadInDbMock).not.toHaveBeenCalled();
    });

    it("rejects replies when parent thread no longer exists", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getThreadByIdMock.mockResolvedValue(null);

      const result = await createThread({
        text: "Nice post!",
        parentId: parentThreadId.toString(),
      });

      expect(getThreadByIdMock).toHaveBeenCalledWith(parentThreadId.toString());
      expect(result).toEqual({
        success: false,
        message: "The thread you're replying to no longer exists.",
      });
      expect(createThreadInDbMock).not.toHaveBeenCalled();
    });

    it("rejects replies when replyAudience policy blocks the viewer", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "rakesh",
      });
      getThreadByIdMock.mockResolvedValue({
        _id: parentThreadId,
        author: { _id: otherUserId, username: "alice" },
        replyAudience: "mentioned",
        mentions: ["bob"],
      });
      canUserReplyToThreadMock.mockResolvedValueOnce({
        allowed: false,
        reason: "Only people mentioned by @alice can reply.",
      });

      const result = await createThread({
        text: "Can I reply?",
        parentId: parentThreadId.toString(),
      });

      expect(result).toEqual({
        success: false,
        message: "Only people mentioned by @alice can reply.",
      });
      expect(createThreadInDbMock).not.toHaveBeenCalled();
    });

    it("validates quote eligibility and rejects missing, reply, or private quoted threads", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "rakesh",
      });

      getThreadByIdMock.mockResolvedValueOnce(null);
      expect(
        await createThread({
          text: "Quoting",
          quotedThreadId: quotedThreadId.toString(),
        }),
      ).toEqual({
        success: false,
        message: "The thread you're quoting no longer exists.",
      });

      getThreadByIdMock.mockResolvedValueOnce({
        _id: quotedThreadId,
        parentId: parentThreadId,
        author: { username: "alice", isPrivate: false },
      });
      expect(
        await createThread({
          text: "Quoting reply",
          quotedThreadId: quotedThreadId.toString(),
        }),
      ).toEqual({
        success: false,
        message: "Replies cannot be quoted yet.",
      });

      getThreadByIdMock.mockResolvedValueOnce({
        _id: quotedThreadId,
        parentId: null,
        author: { username: "alice", isPrivate: true },
      });
      expect(
        await createThread({
          text: "Quoting private",
          quotedThreadId: quotedThreadId.toString(),
        }),
      ).toEqual({
        success: false,
        message: "Threads from private accounts cannot be quoted.",
      });

      expect(createThreadInDbMock).not.toHaveBeenCalled();
    });

    it("creates a quote thread and revalidates home, profile, and quoted thread paths", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({
        _id: userId,
        username: "rakesh",
        defaultReplyAudience: "everyone",
      });
      getThreadByIdMock.mockResolvedValueOnce({
        _id: quotedThreadId,
        publicId: "pub_q",
        parentId: null,
        author: { username: "alice", isPrivate: false },
      });
      createThreadInDbMock.mockResolvedValueOnce({ _id: threadId });

      const result = await createThread({
        text: "Great take!",
        quotedThreadId: quotedThreadId.toString(),
      });

      expect(createThreadInDbMock).toHaveBeenCalledWith(
        expect.objectContaining({
          quotedThreadId,
        }),
      );
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@rakesh");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@alice/thread/pub_q");
      expect(result).toEqual({
        success: true,
        message: "Quote created successfully.",
      });
    });

    it("creates a root thread and revalidates home and profile paths", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "rakesh",
        defaultReplyAudience: "following",
      });
      createThreadInDbMock.mockResolvedValue({ _id: threadId });

      const result = await createThread({ text: "  First post  " });

      expect(filterAllowedMentionsMock).not.toHaveBeenCalled();
      expect(createThreadInDbMock).toHaveBeenCalledWith({
        text: "First post",
        media: [],
        mentions: [],
        hashtags: [],
        authorId: userId,
        parentId: null,
        quotedThreadId: null,
        communityId: null,
        replyAudience: "following",
      });
      expect(revalidatePathMock).toHaveBeenCalledTimes(2);
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@rakesh");
      expect(result).toEqual({
        success: true,
        message: "Thread created successfully.",
      });
    });

    it("filters candidate mentions by allowMentions policy and persists normalized hashtags", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      filterAllowedMentionsMock.mockResolvedValue(["alice"]);
      createThreadInDbMock.mockResolvedValue({ _id: threadId });

      const result = await createThread({
        text: "Shoutout @Alice and @ghost_user for #NextJS #nextjs",
      });

      expect(createThreadInDbMock).toHaveBeenCalledWith({
        text: "Shoutout @Alice and @ghost_user for #NextJS #nextjs",
        media: [],
        mentions: ["alice"],
        hashtags: ["nextjs"],
        authorId: userId,
        parentId: null,
        quotedThreadId: null,
        communityId: null,
        replyAudience: "everyone",
      });
      expect(result).toEqual({
        success: true,
        message: "Thread created successfully.",
      });
    });

    it("creates a reply and revalidates both home and parent thread paths", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "rakesh",
        defaultReplyAudience: "mentioned",
      });
      getThreadByIdMock.mockResolvedValue({
        _id: parentThreadId,
        publicId: "parent_pub",
        parentId: null,
        author: { _id: otherUserId, username: "alice" },
        replyAudience: "everyone",
        mentions: [],
        communityId: null,
      });
      createThreadInDbMock.mockResolvedValue({ _id: threadId });

      const result = await createThread({
        text: "Replying!",
        parentId: parentThreadId.toString(),
      });

      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith(
        `/thread/${parentThreadId.toString()}`,
      );
      expect(revalidatePathMock).toHaveBeenCalledWith(
        "/@alice/thread/parent_pub",
      );
      expect(result).toEqual({
        success: true,
        message: "Reply created successfully.",
      });
    });

    it("creates a nested reply and revalidates deduplicated ancestor thread paths", async () => {
      const rootThreadId = new Types.ObjectId();
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "rakesh",
        defaultReplyAudience: "everyone",
      });
      getThreadByIdMock.mockResolvedValue({
        _id: parentThreadId,
        publicId: "parent_pub",
        parentId: rootThreadId,
        author: { _id: otherUserId, username: "alice" },
        replyAudience: "everyone",
        mentions: [],
        communityId: null,
      });
      getThreadAncestorsMock.mockResolvedValueOnce([
        {
          id: "missing_id",
          publicId: "",
          text: "",
          hasMedia: false,
          isMissing: true,
          author: null,
        },
        {
          id: rootThreadId.toString(),
          publicId: "root_pub",
          text: "Root thread",
          hasMedia: false,
          isMissing: false,
          author: { name: "Bob", username: "bob", image: "/bob.png" },
        },
        {
          id: rootThreadId.toString(),
          publicId: "root_pub",
          text: "Root thread duplicate",
          hasMedia: false,
          isMissing: false,
          author: { name: "Bob", username: "bob", image: "/bob.png" },
        },
      ]);
      createThreadInDbMock.mockResolvedValue({ _id: threadId });

      const result = await createThread({
        text: "Nested reply!",
        parentId: parentThreadId.toString(),
      });

      expect(getThreadAncestorsMock).toHaveBeenCalledWith(rootThreadId);
      expect(revalidatePathMock).toHaveBeenCalledWith("/@bob/thread/root_pub");
      expect(
        revalidatePathMock.mock.calls.filter(
          ([path]) => path === "/@bob/thread/root_pub",
        ),
      ).toHaveLength(1);
      expect(result).toEqual({
        success: true,
        message: "Reply created successfully.",
      });
    });

    it("rejects community thread creation when user is not an active member", async () => {
      const communityId = new Types.ObjectId();
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getCommunityByIdMock.mockResolvedValue({
        _id: communityId,
        publicId: "comm_1",
        ownerId: { _id: otherUserId },
      });
      getCommunityMembershipMock.mockResolvedValue(null);

      const result = await createThread({
        text: "Hello community",
        communityId: communityId.toString(),
      });

      expect(result).toEqual({
        success: false,
        message:
          "Only active community members can post or reply in this community.",
      });
      expect(createThreadInDbMock).not.toHaveBeenCalled();
    });

    it("creates a community thread for an active member and revalidates community path", async () => {
      const communityId = new Types.ObjectId();
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getCommunityByIdMock.mockResolvedValue({
        _id: communityId,
        publicId: "comm_1",
        ownerId: { _id: otherUserId },
      });
      getCommunityMembershipMock.mockResolvedValue({
        status: "active",
        role: "member",
      });
      createThreadInDbMock.mockResolvedValue({ _id: threadId });

      const result = await createThread({
        text: "Community post",
        communityId: communityId.toString(),
      });

      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/comm_1");
      expect(result).toEqual({
        success: true,
        message: "Thread created successfully.",
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockRejectedValue(new Error("DB down"));

      const result = await createThread({ text: "Hello" });

      expect(result).toEqual({
        success: false,
        message: "Unable to create your thread. Please try again.",
      });
    });
  });

  describe("deleteThread", () => {
    it("rejects unauthenticated users and invalid thread IDs", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await deleteThread(threadId.toString())).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      expect(await deleteThread("bad-id")).toEqual({
        success: false,
        message: "Invalid thread ID.",
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      expect(await deleteThread(null)).toEqual({
        success: false,
        message: "Invalid thread ID.",
      });
    });

    it("rejects when user profile, thread, or ownership check fails", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(await deleteThread(threadId.toString())).toEqual({
        success: false,
        message: "User profile not found.",
      });

      getUserByClerkIdMock.mockResolvedValueOnce({ _id: userId });
      getThreadByIdMock.mockResolvedValueOnce(null);
      expect(await deleteThread(threadId.toString())).toEqual({
        success: false,
        message: "Thread or reply not found.",
      });

      getUserByClerkIdMock.mockResolvedValueOnce({ _id: userId });
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        author: { _id: otherUserId, username: "other" },
        parentId: null,
      });
      expect(await deleteThread(threadId.toString())).toEqual({
        success: false,
        message: "You can only delete your own threads and replies.",
      });
      expect(deleteThreadInDbMock).not.toHaveBeenCalled();
    });

    it("returns failure when deletedCount is 0", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });
      getThreadByIdMock.mockResolvedValue({
        _id: threadId,
        publicId: "pub_1",
        author: { _id: userId, username: "alice" },
        parentId: null,
      });
      deleteThreadInDbMock.mockResolvedValue({
        deletedCount: 0,
        deletedMediaKeys: [],
      });

      const result = await deleteThread(threadId.toString());

      expect(result).toEqual({
        success: false,
        message: "Thread or reply not found or already deleted.",
      });
      expect(revalidatePathMock).not.toHaveBeenCalled();
    });

    it("deletes a root thread and revalidates home and thread detail path", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "alice",
      });
      getThreadByIdMock.mockResolvedValue({
        _id: threadId,
        publicId: "pub_1",
        author: { _id: userId, username: "alice" },
        parentId: null,
      });
      deleteThreadInDbMock.mockResolvedValue({
        deletedCount: 1,
        deletedMediaKeys: [],
      });

      const result = await deleteThread(threadId.toString());

      expect(deleteThreadInDbMock).toHaveBeenCalledWith(threadId);
      expect(deleteFilesMock).not.toHaveBeenCalled();
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@alice/thread/pub_1");
      expect(result).toEqual({
        success: true,
        message: "Thread deleted successfully.",
      });
    });

    it("allows a community moderator to delete another member's community thread", async () => {
      const communityId = new Types.ObjectId();
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "alice",
      });
      getThreadByIdMock.mockResolvedValue({
        _id: threadId,
        publicId: "pub_comm_1",
        author: { _id: otherUserId, username: "bob" },
        parentId: null,
        communityId,
      });
      getCommunityByIdMock.mockResolvedValue({
        _id: communityId,
        publicId: "comm_1",
        ownerId: { _id: otherUserId },
      });
      getCommunityMembershipMock.mockResolvedValue({
        status: "active",
        role: "moderator",
      });
      deleteThreadInDbMock.mockResolvedValue({
        deletedCount: 1,
        deletedMediaKeys: [],
      });

      const result = await deleteThread(threadId.toString());

      expect(deleteThreadInDbMock).toHaveBeenCalledWith(threadId);
      expect(revalidatePathMock).toHaveBeenCalledWith("/communities/comm_1");
      expect(result).toEqual({
        success: true,
        message: "Thread deleted successfully.",
      });
    });

    it("deletes associated UploadThing files when deletedMediaKeys is non-empty", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "alice",
      });
      getThreadByIdMock.mockResolvedValue({
        _id: threadId,
        publicId: "pub_1",
        author: { _id: userId, username: "alice" },
        parentId: null,
      });
      deleteThreadInDbMock.mockResolvedValue({
        deletedCount: 1,
        deletedMediaKeys: ["key_1", "key_2"],
      });
      deleteFilesMock.mockResolvedValue({ success: true });

      const result = await deleteThread(threadId.toString());

      expect(deleteFilesMock).toHaveBeenCalledWith(["key_1", "key_2"]);
      expect(result).toEqual({
        success: true,
        message: "Thread deleted successfully.",
      });
    });

    it("still succeeds and logs an error if UploadThing cleanup fails", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "alice",
      });
      getThreadByIdMock.mockResolvedValue({
        _id: threadId,
        publicId: "pub_1",
        author: { _id: userId, username: "alice" },
        parentId: null,
      });
      deleteThreadInDbMock.mockResolvedValue({
        deletedCount: 1,
        deletedMediaKeys: ["key_1"],
      });
      deleteFilesMock.mockRejectedValueOnce(new Error("UploadThing down"));

      const result = await deleteThread(threadId.toString());

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Failed to delete thread media from UploadThing:",
        expect.any(Error),
      );
      expect(result).toEqual({
        success: true,
        message: "Thread deleted successfully.",
      });

      consoleErrorSpy.mockRestore();
    });

    it("deletes a reply and revalidates home and parent thread detail path", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "alice",
      });
      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        publicId: "reply_1",
        author: { _id: userId, username: "alice" },
        parentId: parentThreadId,
      });
      getThreadAncestorsMock.mockResolvedValueOnce([
        {
          id: parentThreadId.toString(),
          publicId: "parent_1",
          text: "Parent",
          hasMedia: false,
          isMissing: false,
          author: { name: "Bob", username: "bob", image: "/bob.png" },
        },
      ]);
      deleteThreadInDbMock.mockResolvedValue({
        deletedCount: 1,
        deletedMediaKeys: [],
      });

      const result = await deleteThread(threadId.toString());

      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@bob/thread/parent_1");
      expect(result).toEqual({
        success: true,
        message: "Reply deleted successfully.",
      });
    });

    it("deletes a reply without revalidating missing parent ancestors", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({
        _id: userId,
        username: "alice",
      });
      deleteThreadInDbMock.mockResolvedValue({
        deletedCount: 1,
        deletedMediaKeys: [],
      });

      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        publicId: "reply_1",
        author: { _id: userId, username: "alice" },
        parentId: parentThreadId,
      });
      getThreadAncestorsMock.mockResolvedValueOnce([]);

      expect(await deleteThread(threadId.toString())).toEqual({
        success: true,
        message: "Reply deleted successfully.",
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).not.toHaveBeenCalledWith(
        "/@bob/thread/parent_1",
      );

      revalidatePathMock.mockClear();

      getThreadByIdMock.mockResolvedValueOnce({
        _id: threadId,
        publicId: "reply_1",
        author: { _id: userId, username: "alice" },
        parentId: parentThreadId,
      });
      getThreadAncestorsMock.mockResolvedValueOnce([
        {
          id: parentThreadId.toString(),
          publicId: "",
          text: "",
          hasMedia: false,
          isMissing: true,
          author: null,
        },
      ]);

      expect(await deleteThread(threadId.toString())).toEqual({
        success: true,
        message: "Reply deleted successfully.",
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).not.toHaveBeenCalledWith(
        "/@bob/thread/parent_1",
      );
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockRejectedValue(new Error("DB error"));

      const result = await deleteThread(threadId.toString());

      expect(result).toEqual({
        success: false,
        message: "Unable to delete this thread. Please try again.",
      });
    });
  });

  describe("fetchMoreFeedThreads", () => {
    const cursor = {
      createdAt: "2026-12-24T00:00:00.000Z",
      id: threadId.toString(),
    };

    it("returns failure when unauthenticated or user profile is missing", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await fetchMoreFeedThreads(cursor)).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(await fetchMoreFeedThreads(cursor)).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });
    });

    it("returns paginated transformed threads on success", async () => {
      const nextCursor = {
        createdAt: "2026-12-23T00:00:00.000Z",
        id: parentThreadId.toString(),
      };
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({ _id: userId });
      getPaginatedFeedThreadsMock.mockResolvedValueOnce({
        threads: [{ _id: threadId }],
        nextCursor,
        hasMore: true,
      });
      buildThreadCardDataMock.mockResolvedValueOnce([
        { id: threadId.toString(), text: "Older thread" },
      ]);

      const result = await fetchMoreFeedThreads(cursor, 5);

      expect(result).toEqual({
        success: true,
        threads: [{ id: threadId.toString(), text: "Older thread" }],
        nextCursor,
        hasMore: true,
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockRejectedValueOnce(new Error("DB error"));

      expect(await fetchMoreFeedThreads(cursor)).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });
    });
  });

  describe("fetchMoreCommunityThreads", () => {
    const communityId = new Types.ObjectId();
    const cursor = {
      createdAt: "2026-12-24T00:00:00.000Z",
      id: threadId.toString(),
    };

    it("rejects unauthenticated users, invalid communityId, missing user, or missing community", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(
        await fetchMoreCommunityThreads(communityId.toString(), cursor),
      ).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      expect(await fetchMoreCommunityThreads("bad-id", cursor)).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(
        await fetchMoreCommunityThreads(communityId.toString(), cursor),
      ).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });

      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({ _id: userId });
      getCommunityByIdMock.mockResolvedValueOnce(null);
      expect(
        await fetchMoreCommunityThreads(communityId.toString(), cursor),
      ).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });
    });

    it("blocks non-members from private communities and allows owners/active members", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: userId });

      getCommunityByIdMock.mockResolvedValueOnce({
        _id: communityId,
        visibility: "private",
        ownerId: { _id: otherUserId },
      });
      getCommunityMembershipMock.mockResolvedValueOnce(null);
      expect(
        await fetchMoreCommunityThreads(communityId.toString(), cursor),
      ).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });

      getCommunityByIdMock.mockResolvedValueOnce({
        _id: communityId,
        visibility: "private",
        ownerId: { _id: otherUserId },
      });
      getCommunityMembershipMock.mockResolvedValueOnce({
        status: "active",
        role: "member",
      });
      getPaginatedCommunityThreadsMock.mockResolvedValueOnce({
        threads: [{ _id: threadId }],
        nextCursor: null,
        hasMore: false,
      });
      buildThreadCardDataMock.mockResolvedValueOnce([
        { id: threadId.toString(), text: "Private post" },
      ]);

      expect(
        await fetchMoreCommunityThreads(communityId.toString(), cursor, 10),
      ).toEqual({
        success: true,
        threads: [{ id: threadId.toString(), text: "Private post" }],
        nextCursor: null,
        hasMore: false,
      });

      getCommunityByIdMock.mockResolvedValueOnce({
        _id: communityId,
        visibility: "public",
        ownerId: { _id: otherUserId },
      });
      getPaginatedCommunityThreadsMock.mockResolvedValueOnce({
        threads: [],
        nextCursor: null,
        hasMore: false,
      });
      buildThreadCardDataMock.mockResolvedValueOnce([]);

      expect(
        await fetchMoreCommunityThreads(communityId.toString(), cursor),
      ).toEqual({
        success: true,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockRejectedValueOnce(new Error("DB error"));

      expect(
        await fetchMoreCommunityThreads(communityId.toString(), cursor),
      ).toEqual({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });
    });
  });
});
