"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import connectToDatabase from "@/database";
import {
  type ContentPreferencesState,
  type InteractionControlsState,
  type NotificationPreferencesState,
  updateUserContentPreferences,
  updateUserInteractionControls,
  updateUserNotificationPreferences,
} from "@/database/actions/settings.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import Bookmark from "@/database/models/bookmark.model";
import CommunityMember from "@/database/models/community-member.model";
import Follow from "@/database/models/follow.model";
import Like from "@/database/models/like.model";
import Repost from "@/database/models/repost.model";
import Thread from "@/database/models/thread.model";
import User from "@/database/models/user.model";
import {
  type UpdateContentPreferencesInput,
  UpdateContentPreferencesSchema,
  type UpdateInteractionControlsInput,
  UpdateInteractionControlsSchema,
  type UpdateNotificationPreferencesInput,
  UpdateNotificationPreferencesSchema,
} from "@/lib/validations/settings";

export type UpdateInteractionControlsResult =
  | {
      success: true;
      data: InteractionControlsState;
      message: string;
    }
  | {
      success: false;
      message: string;
    };

export type UpdateNotificationPreferencesResult =
  | {
      success: true;
      data: NotificationPreferencesState;
      message: string;
    }
  | {
      success: false;
      message: string;
    };

export type UpdateContentPreferencesResult =
  | {
      success: true;
      data: ContentPreferencesState;
      message: string;
    }
  | {
      success: false;
      message: string;
    };

export type AccountLifecycleResult =
  | {
      success: true;
      message: string;
    }
  | {
      success: false;
      message: string;
    };

export async function updateInteractionControlsAction(
  input: UpdateInteractionControlsInput,
): Promise<UpdateInteractionControlsResult> {
  const parsed = UpdateInteractionControlsSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Invalid interaction settings.",
    };
  }

  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return {
      success: false,
      message: "You must be signed in to update settings.",
    };
  }

  const currentUser = await getUserByClerkId(clerkId);

  if (!currentUser) {
    return {
      success: false,
      message: "Complete onboarding before updating settings.",
    };
  }

  try {
    const updated = await updateUserInteractionControls(
      String(currentUser._id),
      parsed.data,
    );

    if (!updated) {
      return {
        success: false,
        message: "Unable to find your account.",
      };
    }

    revalidatePath("/settings");
    revalidatePath("/");
    revalidatePath(`/@${currentUser.username}`);

    return {
      success: true,
      data: updated,
      message: "Interaction settings updated.",
    };
  } catch (error) {
    console.error("Failed to update interaction controls:", error);
    return {
      success: false,
      message: "Unable to update interaction settings right now.",
    };
  }
}

export async function updateNotificationPreferencesAction(
  input: UpdateNotificationPreferencesInput,
): Promise<UpdateNotificationPreferencesResult> {
  const parsed = UpdateNotificationPreferencesSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Invalid notification settings.",
    };
  }

  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return {
      success: false,
      message: "You must be signed in to update settings.",
    };
  }

  const currentUser = await getUserByClerkId(clerkId);

  if (!currentUser) {
    return {
      success: false,
      message: "Complete onboarding before updating settings.",
    };
  }

  try {
    const updated = await updateUserNotificationPreferences(
      String(currentUser._id),
      parsed.data,
    );

    if (!updated) {
      return {
        success: false,
        message: "Unable to find your account.",
      };
    }

    revalidatePath("/settings");
    revalidatePath("/activity");

    return {
      success: true,
      data: updated,
      message: "Notification preferences updated.",
    };
  } catch (error) {
    console.error("Failed to update notification preferences:", error);
    return {
      success: false,
      message: "Unable to update notification preferences right now.",
    };
  }
}

export async function updateContentPreferencesAction(
  input: UpdateContentPreferencesInput,
): Promise<UpdateContentPreferencesResult> {
  const parsed = UpdateContentPreferencesSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid content settings.",
    };
  }

  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return {
      success: false,
      message: "You must be signed in to update settings.",
    };
  }

  const currentUser = await getUserByClerkId(clerkId);

  if (!currentUser) {
    return {
      success: false,
      message: "Complete onboarding before updating settings.",
    };
  }

  try {
    const updated = await updateUserContentPreferences(
      String(currentUser._id),
      parsed.data,
    );

    if (!updated) {
      return {
        success: false,
        message: "Unable to find your account.",
      };
    }

    revalidatePath("/settings");
    revalidatePath("/");

    return {
      success: true,
      data: updated,
      message: "Content preferences updated.",
    };
  } catch (error) {
    console.error("Failed to update content preferences:", error);
    return {
      success: false,
      message: "Unable to update content preferences right now.",
    };
  }
}

export async function deactivateAccountAction(): Promise<AccountLifecycleResult> {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return {
      success: false,
      message: "You must be signed in to deactivate your account.",
    };
  }

  const currentUser = await getUserByClerkId(clerkId);

  if (!currentUser) {
    return {
      success: false,
      message: "Unable to find your account.",
    };
  }

  try {
    await connectToDatabase();

    await User.updateOne(
      { _id: currentUser._id },
      { $set: { isDeactivated: true } },
    );

    revalidatePath("/");
    revalidatePath("/settings");
    revalidatePath(`/@${currentUser.username}`);

    return {
      success: true,
      message: "Your account has been deactivated. Signing you out...",
    };
  } catch (error) {
    console.error("Failed to deactivate account:", error);
    return {
      success: false,
      message: "Unable to deactivate your account right now.",
    };
  }
}

export async function deleteAccountAction(): Promise<AccountLifecycleResult> {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return {
      success: false,
      message: "You must be signed in to delete your account.",
    };
  }

  const currentUser = await getUserByClerkId(clerkId);

  if (!currentUser) {
    return {
      success: false,
      message: "Unable to find your account.",
    };
  }

  try {
    await connectToDatabase();

    const userId = currentUser._id;

    await Promise.all([
      Follow.deleteMany({
        $or: [{ follower: userId }, { following: userId }],
      }),
      Like.deleteMany({ user: userId }),
      Bookmark.deleteMany({ userId }),
      Repost.deleteMany({ userId }),
      CommunityMember.deleteMany({ userId }),
      Thread.deleteMany({ author: userId }),
      User.deleteOne({ _id: userId }),
    ]);

    const client = await clerkClient();
    await client.users.deleteUser(clerkId);

    revalidatePath("/");
    revalidatePath("/settings");

    return {
      success: true,
      message: "Your account has been permanently deleted.",
    };
  } catch (error) {
    console.error("Failed to delete account:", error);
    return {
      success: false,
      message: "Unable to delete your account right now.",
    };
  }
}
