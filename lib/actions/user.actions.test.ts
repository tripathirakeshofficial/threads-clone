import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  getUserByClerkIdMock,
  getUserByUsernameMock,
  createUserMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  getUserByClerkIdMock: vi.fn(),
  getUserByUsernameMock: vi.fn(),
  createUserMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/database/actions/user.actions", () => ({
  getUserByClerkId: getUserByClerkIdMock,
  getUserByUsername: getUserByUsernameMock,
  createUser: createUserMock,
}));

import { onboardUser } from "@/lib/actions/user.actions";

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
