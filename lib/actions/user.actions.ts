"use server";

import { auth } from "@clerk/nextjs/server";

import {
  createUser,
  getUserByClerkId,
  getUserByUsername,
} from "@/database/actions/user.actions";
import { UserValidation } from "@/lib/validations/user";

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
    const existingUsername = await getUserByUsername(
      validationResult.data.username,
    );

    if (existingUsername) {
      return {
        success: false,
        message: "This username is already taken. Please choose another.",
      };
    }

    await createUser({
      clerkId: userId,
      username: validationResult.data.username,
      name: validationResult.data.name,
      bio: validationResult.data.bio,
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
