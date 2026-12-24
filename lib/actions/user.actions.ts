"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import {
  createUser,
  getUserByClerkId,
  getUserByUsername,
  updateUserProfile,
} from "@/database/actions/user.actions";
import { UserValidation } from "@/lib/validations/user";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;

const RESERVED_USERNAMES = new Set([
  "activity",
  "admin",
  "api",
  "communities",
  "create-thread",
  "explore",
  "home",
  "messages",
  "notifications",
  "onboarding",
  "profile",
  "search",
  "settings",
  "sign-in",
  "sign-up",
  "thread",
  "threads",
]);

// Only accept profile images from trusted providers.
const isAllowedProfileImage = (value: string): boolean => {
  try {
    const url = new URL(value);

    const isClerkImage = ["img.clerk.com", "images.clerk.dev"].includes(
      url.hostname,
    );

    const isUploadThingImage =
      url.hostname.endsWith(".ufs.sh") && url.pathname.startsWith("/f/");

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (isClerkImage || isUploadThingImage)
    );
  } catch {
    return false;
  }
};

export async function checkUsernameAvailability(rawUsername: string) {
  const { userId } = await auth();

  if (!userId) {
    return {
      available: false,
      status: "error" as const,
      message: "Unauthorized. Please sign in again.",
    };
  }

  const normalized = rawUsername.trim().toLowerCase();

  if (!USERNAME_PATTERN.test(normalized)) {
    return {
      available: false,
      status: "invalid" as const,
      message:
        "Username must be 3–30 characters using only letters, numbers, and underscores.",
    };
  }

  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      available: false,
      status: "reserved" as const,
      message: "This username is reserved. Please choose another.",
    };
  }

  try {
    const currentUser = await getUserByClerkId(userId);

    if (currentUser && currentUser.username === normalized) {
      return {
        available: true,
        status: "unchanged" as const,
        message: "",
      };
    }

    const existingUser = await getUserByUsername(normalized);

    if (existingUser) {
      return {
        available: false,
        status: "taken" as const,
        message: "This username is already taken.",
      };
    }

    return {
      available: true,
      status: "available" as const,
      message: "Username is available.",
    };
  } catch {
    return {
      available: false,
      status: "error" as const,
      message: "Unable to check username availability right now.",
    };
  }
}

export async function onboardUser(values: unknown) {
  // Authenticate the user using the server-side Clerk session.
  const { userId } = await auth();

  if (!userId) {
    return {
      success: false,
      message: "Unauthorized. Please sign in again.",
    };
  }

  // Validate and normalize submitted profile data.
  const validationResult = UserValidation.safeParse(values);

  if (!validationResult.success) {
    return {
      success: false,
      message: "Invalid profile information. Please check your details.",
    };
  }

  const normalizedUsername = validationResult.data.username
    .trim()
    .toLowerCase();

  if (RESERVED_USERNAMES.has(normalizedUsername)) {
    return {
      success: false,
      message: "This username is reserved. Please choose another.",
    };
  }

  // Reject profile image URLs from untrusted providers.
  if (!isAllowedProfileImage(validationResult.data.profile_photo)) {
    return {
      success: false,
      message: "Please use a profile image from an approved provider.",
    };
  }

  try {
    // Prevent an authenticated user from creating multiple profiles.
    const existingUser = await getUserByClerkId(userId);

    if (existingUser) {
      return {
        success: false,
        message: "Your profile already exists.",
      };
    }

    // Check username availability before attempting profile creation.
    const existingUsername = await getUserByUsername(normalizedUsername);

    if (existingUsername) {
      return {
        success: false,
        message: "This username is already taken. Please choose another.",
      };
    }

    await createUser({
      clerkId: userId,
      username: normalizedUsername,
      name: validationResult.data.name.trim(),
      bio: (validationResult.data.bio ?? "").trim(),
      image: validationResult.data.profile_photo,
    });

    return {
      success: true,
      message: "Profile created successfully.",
    };
  } catch (error) {
    // Handle duplicate-key errors caused by concurrent profile creation.
    if (typeof error === "object" && error !== null && "code" in error) {
      const mongoError = error as {
        code: number;
        keyPattern?: Record<string, number>;
      };

      if (mongoError.code === 11000) {
        if (mongoError.keyPattern?.username) {
          return {
            success: false,
            message: "This username is already taken. Please choose another.",
          };
        }

        if (mongoError.keyPattern?.clerkId) {
          return {
            success: false,
            message: "Your profile already exists.",
          };
        }
      }
    }

    // Return a safe message without exposing internal database errors.
    return {
      success: false,
      message: "Unable to create your profile. Please try again.",
    };
  }
}

export async function updateCurrentUserProfile(values: unknown) {
  const { userId } = await auth();

  if (!userId) {
    return {
      success: false,
      message: "Unauthorized. Please sign in again.",
    };
  }

  const validationResult = UserValidation.safeParse(values);

  if (!validationResult.success) {
    return {
      success: false,
      message: "Invalid profile information. Please check your details.",
    };
  }

  const normalizedName = validationResult.data.name.trim();
  const normalizedUsername = validationResult.data.username
    .trim()
    .toLowerCase();
  const normalizedBio = (validationResult.data.bio ?? "").trim();

  if (!normalizedName) {
    return {
      success: false,
      message: "Name cannot be empty.",
    };
  }

  if (!USERNAME_PATTERN.test(normalizedUsername)) {
    return {
      success: false,
      message:
        "Username must be 3–30 characters using only letters, numbers, and underscores.",
    };
  }

  if (RESERVED_USERNAMES.has(normalizedUsername)) {
    return {
      success: false,
      message: "This username is reserved. Please choose another.",
    };
  }

  if (!isAllowedProfileImage(validationResult.data.profile_photo)) {
    return {
      success: false,
      message: "Please use a profile image from an approved provider.",
    };
  }

  try {
    const currentUser = await getUserByClerkId(userId);

    if (!currentUser) {
      return {
        success: false,
        message: "Profile not found.",
      };
    }

    if (normalizedUsername !== currentUser.username) {
      const existingUsername = await getUserByUsername(normalizedUsername);

      if (existingUsername) {
        return {
          success: false,
          message: "This username is already taken. Please choose another.",
        };
      }
    }

    const previousUsername = currentUser.username;

    const updatedUser = await updateUserProfile(userId, {
      username: normalizedUsername,
      name: normalizedName,
      bio: normalizedBio,
      image: validationResult.data.profile_photo,
    });

    if (!updatedUser) {
      return {
        success: false,
        message: "Unable to update your profile. Please try again.",
      };
    }

    revalidatePath("/");
    revalidatePath(`/@${previousUsername}`);
    revalidatePath(`/@${updatedUser.username}`);

    return {
      success: true,
      username: updatedUser.username,
      message: "Profile updated successfully.",
    };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      const mongoError = error as {
        code: number;
        keyPattern?: Record<string, number>;
      };

      if (mongoError.code === 11000 && mongoError.keyPattern?.username) {
        return {
          success: false,
          message: "This username is already taken. Please choose another.",
        };
      }
    }

    return {
      success: false,
      message: "Unable to update your profile. Please try again.",
    };
  }
}
