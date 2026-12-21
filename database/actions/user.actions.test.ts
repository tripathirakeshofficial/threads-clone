import { beforeEach, describe, expect, it, vi } from "vitest";

const { connectToDatabaseMock, findOneMock, createMock, findOneAndUpdateMock } =
  vi.hoisted(() => ({
    connectToDatabaseMock: vi.fn(),
    findOneMock: vi.fn(),
    createMock: vi.fn(),
    findOneAndUpdateMock: vi.fn(),
  }));

vi.mock("@/database", () => ({
  default: connectToDatabaseMock,
}));

vi.mock("@/database/models/user.model", () => ({
  default: {
    findOne: findOneMock,
    create: createMock,
    findOneAndUpdate: findOneAndUpdateMock,
  },
}));

import {
  createUser,
  getUserByClerkId,
  getUserByUsername,
  updateUserProfile,
} from "@/database/actions/user.actions";

describe("database/actions/user.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    connectToDatabaseMock.mockResolvedValue(undefined);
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

  describe("createUser", () => {
    it("normalizes username and creates a new user", async () => {
      const input = {
        clerkId: "clerk_123",
        username: "  Alice_01 ",
        name: "Alice",
        image: "https://img.clerk.com/alice.png",
        bio: "Hello",
      };
      const created = { _id: "u1", ...input, username: "alice_01" };
      createMock.mockResolvedValue(created);

      const result = await createUser(input);

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(createMock).toHaveBeenCalledWith({
        ...input,
        username: "alice_01",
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

    it("normalizes username when provided and updates with validators enabled", async () => {
      const updated = { _id: "u1", username: "new_name", bio: "Updated bio" };
      findOneAndUpdateMock.mockResolvedValue(updated);

      const result = await updateUserProfile("clerk_123", {
        username: "  New_Name ",
        bio: "Updated bio",
      });

      expect(connectToDatabaseMock).toHaveBeenCalledTimes(1);
      expect(findOneAndUpdateMock).toHaveBeenCalledWith(
        { clerkId: "clerk_123" },
        { $set: { username: "new_name", bio: "Updated bio" } },
        { new: true, runValidators: true },
      );
      expect(result).toEqual(updated);
    });

    it("updates non-username fields without adding an undefined username key", async () => {
      const updated = { _id: "u1", name: "New Display Name" };
      findOneAndUpdateMock.mockResolvedValue(updated);

      const result = await updateUserProfile("clerk_123", {
        name: "New Display Name",
      });

      expect(findOneAndUpdateMock).toHaveBeenCalledWith(
        { clerkId: "clerk_123" },
        { $set: { name: "New Display Name" } },
        { new: true, runValidators: true },
      );
      expect(result).toEqual(updated);
    });
  });
});
