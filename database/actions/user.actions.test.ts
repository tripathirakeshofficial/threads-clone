import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  connectToDatabaseMock,
  findMock,
  findOneMock,
  createMock,
  findOneAndUpdateMock,
  selectMock,
  leanMock,
} = vi.hoisted(() => ({
  connectToDatabaseMock: vi.fn(),
  findMock: vi.fn(),
  findOneMock: vi.fn(),
  createMock: vi.fn(),
  findOneAndUpdateMock: vi.fn(),
  selectMock: vi.fn(),
  leanMock: vi.fn(),
}));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  ALLOW_MENTIONS_OPTIONS: ["everyone", "following", "none"],
  REPLY_AUDIENCE_OPTIONS: ["everyone", "following", "mentioned"],
  default: {
    find: findMock,
    findOne: findOneMock,
    create: createMock,
    findOneAndUpdate: findOneAndUpdateMock,
  },
}));

import {
  createUser,
  getExistingUsernames,
  getUserByClerkId,
  getUserByUsername,
  updateUserProfile,
} from "@/database/actions/user.actions";

describe("database/actions/user.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
    findMock.mockReturnValue({ select: selectMock });
    selectMock.mockReturnValue({ lean: leanMock });
  });

  describe("getUserByClerkId", () => {
    it("connects to the database and queries by clerkId", async () => {
      const mockUser = { _id: "u1", clerkId: "clerk_123" };
      findOneMock.mockResolvedValue(mockUser);

      const result = await getUserByClerkId("clerk_123");

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(findOneMock).toHaveBeenCalledWith({ clerkId: "clerk_123" });
      expect(result).toEqual(mockUser);
    });
  });

  describe("getUserByUsername", () => {
    it("trims and lowercases the username before querying", async () => {
      const mockUser = { _id: "u1", username: "rakesh_dev" };
      findOneMock.mockResolvedValue(mockUser);

      const result = await getUserByUsername("  Rakesh_Dev  ");

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(findOneMock).toHaveBeenCalledWith({ username: "rakesh_dev" });
      expect(result).toEqual(mockUser);
    });
  });

  describe("getExistingUsernames", () => {
    it("returns an empty array without connecting when no valid usernames are provided", async () => {
      expect(await getExistingUsernames([])).toEqual([]);
      expect(await getExistingUsernames(["   ", ""])).toEqual([]);
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
    });

    it("normalizes, deduplicates, and returns matching usernames", async () => {
      leanMock.mockResolvedValue([{ username: "alice" }, { username: "bob" }]);

      const result = await getExistingUsernames([
        " Alice ",
        "bob",
        "ALICE",
        "unknown",
      ]);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(findMock).toHaveBeenCalledWith({
        username: { $in: ["alice", "bob", "unknown"] },
      });
      expect(selectMock).toHaveBeenCalledWith("username -_id");
      expect(result).toEqual(["alice", "bob"]);
    });
  });

  describe("createUser", () => {
    it("creates a user with normalized username and defaults", async () => {
      const created = { _id: "u1", username: "rakesh" };
      createMock.mockResolvedValue(created);

      const result = await createUser({
        clerkId: "clerk_123",
        name: "Rakesh",
        username: "  Rakesh ",
        image: "",
      });

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(createMock).toHaveBeenCalledWith({
        clerkId: "clerk_123",
        name: "Rakesh",
        username: "rakesh",
        image: "",
      });
      expect(result).toEqual(created);
    });
  });

  describe("updateUserProfile", () => {
    it("returns null without connecting when updates object is empty", async () => {
      const result = await updateUserProfile("clerk_123", {});

      expect(result).toBeNull();
      expect(connectToDatabaseMock).not.toHaveBeenCalled();
      expect(findOneAndUpdateMock).not.toHaveBeenCalled();
    });

    it("updates profile fields by clerkId and returns the updated document", async () => {
      const updated = { _id: "u1", name: "Updated Name" };
      findOneAndUpdateMock.mockResolvedValue(updated);

      const result = await updateUserProfile("clerk_123", {
        name: "Updated Name",
        bio: "New bio",
      });

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(findOneAndUpdateMock).toHaveBeenCalledWith(
        { clerkId: "clerk_123" },
        {
          $set: {
            name: "Updated Name",
            bio: "New bio",
          },
        },
        { new: true, runValidators: true },
      );
      expect(result).toEqual(updated);
    });

    it("normalizes username when included in updates", async () => {
      const updated = { _id: "u1", username: "new_handle" };
      findOneAndUpdateMock.mockResolvedValue(updated);

      const result = await updateUserProfile("clerk_123", {
        username: "  New_Handle ",
      });

      expect(findOneAndUpdateMock).toHaveBeenCalledWith(
        { clerkId: "clerk_123" },
        {
          $set: {
            username: "new_handle",
          },
        },
        { new: true, runValidators: true },
      );
      expect(result).toEqual(updated);
    });
  });
});
