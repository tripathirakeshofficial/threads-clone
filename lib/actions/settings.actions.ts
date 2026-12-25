"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import {
  type InteractionControlsState,
  updateUserInteractionControls,
} from "@/database/actions/settings.actions";
import { getUserByClerkId } from "@/database/actions/user.actions";
import {
  type UpdateInteractionControlsInput,
  UpdateInteractionControlsSchema,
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
