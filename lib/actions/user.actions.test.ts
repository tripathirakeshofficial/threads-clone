import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  revalidatePathMock,
  getUserByClerkIdMock,
  getUserByUsernameMock,
  createUserMock,
  updateUserProfileMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getUserByUsernameMock: vi.fn(),
  createUserMock: vi.fn(),
  updateUserProfileMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
  getUserByUsername: getUserByUsernameMock,
  createUser: createUserMock,
  updateUserProfile: updateUserProfileMock,
}));

import {
  checkUsernameAvailability,
  onboardUser,
  updateCurrentUserProfile,
} from "@/lib/actions/user.actions";

describe("lib/actions/user.actions", () => {
  const validPayload = {
    profile_photo: "https://img.clerk.com/avatar.png",
    name: "  Rakesh  ",
    username: "  Rakesh_Dev01  ",
    bio: "  Building a Threads clone  ",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("checkUsernameAvailability", () => {
    it("rejects unauthenticated users", async () => {
      authMock.mockResolvedValueOnce({ userId: null });

      expect(await checkUsernameAvailability("alice_dev")).toEqual({
        available: false,
        status: "error",
        message: "Unauthorized. Please sign in again.",
      });
    });

    it("rejects invalid and reserved usernames", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      expect(await checkUsernameAvailability("a!")).toEqual({
        available: false,
        status: "invalid",
        message:
          "Username must be 3–30 characters using only letters, numbers, and underscores.",
      });

      expect(await checkUsernameAvailability("  Settings ")).toEqual({
        available: false,
        status: "reserved",
        message: "This username is reserved. Please choose another.",
      });
    });

    it("returns unchanged when username matches the current user", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({ username: "alice_dev" });

      expect(await checkUsernameAvailability("Alice_Dev")).toEqual({
        available: true,
        status: "unchanged",
        message: "",
      });
      expect(getUserByUsernameMock).not.toHaveBeenCalled();
    });

    it("returns taken when another user owns the username", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({ username: "alice_dev" });
      getUserByUsernameMock.mockResolvedValueOnce({ _id: "other_user" });

      expect(await checkUsernameAvailability("bob_dev")).toEqual({
        available: false,
        status: "taken",
        message: "This username is already taken.",
      });
    });

    it("returns available when username is free", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({ username: "alice_dev" });
      getUserByUsernameMock.mockResolvedValueOnce(null);

      expect(await checkUsernameAvailability("fresh_user")).toEqual({
        available: true,
        status: "available",
        message: "Username is available.",
      });
    });

    it("handles unexpected errors gracefully", async () => {
      authMock.mockResolvedValueOnce({ userId: "clerk_123" });
      getUserByClerkIdMock.mockRejectedValueOnce(new Error("DB down"));

      expect(await checkUsernameAvailability("fresh_user")).toEqual({
        available: false,
        status: "error",
        message: "Unable to check username availability right now.",
      });
    });
  });

  describe("onboardUser", () => {
    it("rejects unauthenticated users", async () => {
      authMock.mockResolvedValue({ userId: null });

      const result = await onboardUser(validPayload);

      expect(result).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects invalid profile payloads", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      const result = await onboardUser({
        profile_photo: "https://img.clerk.com/avatar.png",
        name: "Ra",
        username: "bad-username!",
      });

      expect(result).toEqual({
        success: false,
        message: "Invalid profile information. Please check your details.",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects reserved usernames", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      const result = await onboardUser({
        ...validPayload,
        username: "settings",
      });

      expect(result).toEqual({
        success: false,
        message: "This username is reserved. Please choose another.",
      });
      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects profile images from untrusted providers or disallowed URL formats", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      const disallowedUrls = [
        "https://example.com/avatar.png",
        "http://img.clerk.com/avatar.png",
        "https://img.clerk.com:8443/avatar.png",
        "https://user:pass@img.clerk.com/avatar.png",
        "https://app.ufs.sh/other/file.png",
      ];

      for (const profile_photo of disallowedUrls) {
        const result = await onboardUser({ ...validPayload, profile_photo });
        expect(result).toEqual({
          success: false,
          message: "Please use a profile image from an approved provider.",
        });
      }

      expect(getUserByClerkIdMock).not.toHaveBeenCalled();
    });

    it("rejects when the user already has a profile", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ _id: "existing_id" });

      const result = await onboardUser(validPayload);

      expect(result).toEqual({
        success: false,
        message: "Your profile already exists.",
      });
      expect(getUserByUsernameMock).not.toHaveBeenCalled();
    });

    it("rejects when the normalized username is already taken", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue(null);
      getUserByUsernameMock.mockResolvedValue({ _id: "other_user" });

      const result = await onboardUser(validPayload);

      expect(getUserByUsernameMock).toHaveBeenCalledWith("rakesh_dev01");
      expect(result).toEqual({
        success: false,
        message: "This username is already taken. Please choose another.",
      });
      expect(createUserMock).not.toHaveBeenCalled();
    });

    it("creates a user profile with Clerk and UploadThing image URLs", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue(null);
      getUserByUsernameMock.mockResolvedValue(null);
      createUserMock.mockResolvedValue({ _id: "new_id" });

      const clerkResult = await onboardUser(validPayload);

      expect(createUserMock).toHaveBeenCalledWith({
        clerkId: "clerk_123",
        username: "rakesh_dev01",
        name: "Rakesh",
        bio: "Building a Threads clone",
        image: "https://img.clerk.com/avatar.png",
      });
      expect(clerkResult).toEqual({
        success: true,
        message: "Profile created successfully.",
      });

      const ufsResult = await onboardUser({
        ...validPayload,
        profile_photo: "https://utfs.ufs.sh/f/abc123.png",
      });

      expect(ufsResult).toEqual({
        success: true,
        message: "Profile created successfully.",
      });
    });

    it("handles concurrent duplicate-key (11000) errors for username and clerkId", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue(null);
      getUserByUsernameMock.mockResolvedValue(null);

      createUserMock.mockRejectedValueOnce({
        code: 11000,
        keyPattern: { username: 1 },
      });
      expect(await onboardUser(validPayload)).toEqual({
        success: false,
        message: "This username is already taken. Please choose another.",
      });

      createUserMock.mockRejectedValueOnce({
        code: 11000,
        keyPattern: { clerkId: 1 },
      });
      expect(await onboardUser(validPayload)).toEqual({
        success: false,
        message: "Your profile already exists.",
      });
    });

    it("handles unexpected errors safely", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue(null);
      getUserByUsernameMock.mockResolvedValue(null);
      createUserMock.mockRejectedValue(new Error("Connection reset"));

      expect(await onboardUser(validPayload)).toEqual({
        success: false,
        message: "Unable to create your profile. Please try again.",
      });
    });

    it("falls back to the generic message for non-11000 errors or unrelated duplicate keys", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue(null);
      getUserByUsernameMock.mockResolvedValue(null);

      createUserMock.mockRejectedValueOnce({ code: 500 });
      expect(await onboardUser(validPayload)).toEqual({
        success: false,
        message: "Unable to create your profile. Please try again.",
      });

      createUserMock.mockRejectedValueOnce({
        code: 11000,
        keyPattern: { email: 1 },
      });
      expect(await onboardUser(validPayload)).toEqual({
        success: false,
        message: "Unable to create your profile. Please try again.",
      });
    });
  });

  describe("updateCurrentUserProfile", () => {
    it("rejects unauthenticated users, invalid payloads, reserved usernames, and untrusted images", async () => {
      authMock.mockResolvedValueOnce({ userId: null });
      expect(await updateCurrentUserProfile(validPayload)).toEqual({
        success: false,
        message: "Unauthorized. Please sign in again.",
      });

      authMock.mockResolvedValue({ userId: "clerk_123" });

      expect(
        await updateCurrentUserProfile({
          ...validPayload,
          name: "A",
        }),
      ).toEqual({
        success: false,
        message: "Invalid profile information. Please check your details.",
      });

      expect(
        await updateCurrentUserProfile({
          ...validPayload,
          username: "admin",
        }),
      ).toEqual({
        success: false,
        message: "This username is reserved. Please choose another.",
      });

      expect(
        await updateCurrentUserProfile({
          ...validPayload,
          profile_photo: "https://example.com/bad.png",
        }),
      ).toEqual({
        success: false,
        message: "Please use a profile image from an approved provider.",
      });
    });

    it("rejects when profile is not found or new username is taken", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });

      getUserByClerkIdMock.mockResolvedValueOnce(null);
      expect(await updateCurrentUserProfile(validPayload)).toEqual({
        success: false,
        message: "Profile not found.",
      });

      getUserByClerkIdMock.mockResolvedValueOnce({ username: "old_user" });
      getUserByUsernameMock.mockResolvedValueOnce({ _id: "other_user" });
      expect(await updateCurrentUserProfile(validPayload)).toEqual({
        success: false,
        message: "This username is already taken. Please choose another.",
      });
      expect(updateUserProfileMock).not.toHaveBeenCalled();
    });

    it("updates profile, skips username lookup when unchanged, and revalidates paths", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValueOnce({ username: "rakesh_dev01" });
      updateUserProfileMock.mockResolvedValueOnce({ username: "rakesh_dev01" });

      const result = await updateCurrentUserProfile(validPayload);

      expect(getUserByUsernameMock).not.toHaveBeenCalled();
      expect(updateUserProfileMock).toHaveBeenCalledWith("clerk_123", {
        username: "rakesh_dev01",
        name: "Rakesh",
        bio: "Building a Threads clone",
        image: "https://img.clerk.com/avatar.png",
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/");
      expect(revalidatePathMock).toHaveBeenCalledWith("/@rakesh_dev01");
      expect(result).toEqual({
        success: true,
        username: "rakesh_dev01",
        message: "Profile updated successfully.",
      });
    });

    it("handles null update result, duplicate-key errors, and unexpected failures", async () => {
      authMock.mockResolvedValue({ userId: "clerk_123" });
      getUserByClerkIdMock.mockResolvedValue({ username: "old_user" });
      getUserByUsernameMock.mockResolvedValue(null);

      updateUserProfileMock.mockResolvedValueOnce(null);
      expect(await updateCurrentUserProfile(validPayload)).toEqual({
        success: false,
        message: "Unable to update your profile. Please try again.",
      });

      updateUserProfileMock.mockRejectedValueOnce({
        code: 11000,
        keyPattern: { username: 1 },
      });
      expect(await updateCurrentUserProfile(validPayload)).toEqual({
        success: false,
        message: "This username is already taken. Please choose another.",
      });

      updateUserProfileMock.mockRejectedValueOnce(new Error("DB error"));
      expect(await updateCurrentUserProfile(validPayload)).toEqual({
        success: false,
        message: "Unable to update your profile. Please try again.",
      });
    });
  });
});
