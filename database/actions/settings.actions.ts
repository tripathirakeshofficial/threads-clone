import { Types } from "mongoose";

import connectToDatabase from "@/database";
import Follow from "@/database/models/follow.model";
import User, {
  type AllowMentionsOption,
  type ReplyAudienceOption,
} from "@/database/models/user.model";

export interface InteractionControlsState {
  allowMentions: AllowMentionsOption;
  defaultReplyAudience: ReplyAudienceOption;
  hideLikeCounts: boolean;
}

export interface UpdateInteractionControlsPayload {
  allowMentions?: AllowMentionsOption;
  defaultReplyAudience?: ReplyAudienceOption;
  hideLikeCounts?: boolean;
}

export interface ReplyPermissionResult {
  allowed: boolean;
  reason?: string;
}

const DEFAULT_INTERACTION_CONTROLS: InteractionControlsState = {
  allowMentions: "everyone",
  defaultReplyAudience: "everyone",
  hideLikeCounts: false,
};

const toObjectId = (id: string | Types.ObjectId): Types.ObjectId =>
  id instanceof Types.ObjectId ? id : new Types.ObjectId(id);

const normalizeControls = (
  doc?: {
    allowMentions?: AllowMentionsOption;
    defaultReplyAudience?: ReplyAudienceOption;
    hideLikeCounts?: boolean;
  } | null,
): InteractionControlsState => ({
  allowMentions:
    doc?.allowMentions ?? DEFAULT_INTERACTION_CONTROLS.allowMentions,
  defaultReplyAudience:
    doc?.defaultReplyAudience ??
    DEFAULT_INTERACTION_CONTROLS.defaultReplyAudience,
  hideLikeCounts: Boolean(
    doc?.hideLikeCounts ?? DEFAULT_INTERACTION_CONTROLS.hideLikeCounts,
  ),
});

export async function getUserInteractionControls(
  userIdInput: string | Types.ObjectId,
): Promise<InteractionControlsState | null> {
  await connectToDatabase();

  const user = await User.findById(toObjectId(userIdInput))
    .select("allowMentions defaultReplyAudience hideLikeCounts")
    .lean<{
      allowMentions?: AllowMentionsOption;
      defaultReplyAudience?: ReplyAudienceOption;
      hideLikeCounts?: boolean;
    } | null>();

  if (!user) {
    return null;
  }

  return normalizeControls(user);
}

export async function updateUserInteractionControls(
  userIdInput: string | Types.ObjectId,
  payload: UpdateInteractionControlsPayload,
): Promise<InteractionControlsState | null> {
  await connectToDatabase();

  const updateDoc: UpdateInteractionControlsPayload = {};
  if (payload.allowMentions !== undefined) {
    updateDoc.allowMentions = payload.allowMentions;
  }
  if (payload.defaultReplyAudience !== undefined) {
    updateDoc.defaultReplyAudience = payload.defaultReplyAudience;
  }
  if (payload.hideLikeCounts !== undefined) {
    updateDoc.hideLikeCounts = payload.hideLikeCounts;
  }

  const updated = await User.findByIdAndUpdate(
    toObjectId(userIdInput),
    { $set: updateDoc },
    { new: true, runValidators: true },
  )
    .select("allowMentions defaultReplyAudience hideLikeCounts")
    .lean<{
      allowMentions?: AllowMentionsOption;
      defaultReplyAudience?: ReplyAudienceOption;
      hideLikeCounts?: boolean;
    } | null>();

  if (!updated) {
    return null;
  }

  return normalizeControls(updated);
}

// Filter candidate @mentions down to existing users whose allowMentions setting permits the author.
export async function filterAllowedMentions(
  authorIdInput: string | Types.ObjectId,
  candidateUsernames: string[],
): Promise<string[]> {
  const normalized = Array.from(
    new Set(
      candidateUsernames
        .map((name) => name.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  if (normalized.length === 0) {
    return [];
  }

  await connectToDatabase();

  const authorObjectId = toObjectId(authorIdInput);
  const authorIdStr = String(authorObjectId);

  const users = await User.find({ username: { $in: normalized } })
    .select("_id username allowMentions")
    .lean<
      Array<{
        _id: Types.ObjectId;
        username: string;
        allowMentions?: AllowMentionsOption;
      }>
    >();

  if (users.length === 0) {
    return [];
  }

  const allowedUsernames = new Set<string>();
  const followingCheckUsers: Array<{ _id: Types.ObjectId; username: string }> =
    [];

  for (const target of users) {
    if (String(target._id) === authorIdStr) {
      allowedUsernames.add(target.username);
      continue;
    }

    const policy = target.allowMentions ?? "everyone";
    if (policy === "everyone") {
      allowedUsernames.add(target.username);
    } else if (policy === "following") {
      followingCheckUsers.push({ _id: target._id, username: target.username });
    }
  }

  if (followingCheckUsers.length > 0) {
    const activeFollows = await Follow.find({
      follower: { $in: followingCheckUsers.map((u) => u._id) },
      following: authorObjectId,
      status: "active",
    })
      .select("follower")
      .lean<Array<{ follower: Types.ObjectId }>>();

    const followerIdSet = new Set(activeFollows.map((f) => String(f.follower)));

    for (const target of followingCheckUsers) {
      if (followerIdSet.has(String(target._id))) {
        allowedUsernames.add(target.username);
      }
    }
  }

  return normalized.filter((username) => allowedUsernames.has(username));
}

// Check whether a viewer is allowed to reply to a thread based on its replyAudience setting.
export async function canUserReplyToThread(params: {
  viewerId: string | Types.ObjectId | null;
  viewerUsername?: string | null;
  threadAuthorId: string | Types.ObjectId | null;
  threadAuthorUsername?: string | null;
  replyAudience?: ReplyAudienceOption;
  mentions?: string[];
}): Promise<ReplyPermissionResult> {
  const audience = params.replyAudience ?? "everyone";

  if (audience === "everyone" || !params.threadAuthorId) {
    return { allowed: true };
  }

  const authorIdStr = String(params.threadAuthorId);
  if (params.viewerId && String(params.viewerId) === authorIdStr) {
    return { allowed: true };
  }

  const authorHandle = params.threadAuthorUsername
    ? `@${params.threadAuthorUsername}`
    : "the author";

  if (audience === "mentioned") {
    const normalizedViewer = params.viewerUsername?.trim().toLowerCase();
    const mentionedSet = new Set(
      (params.mentions ?? []).map((m) => m.trim().toLowerCase()),
    );

    if (normalizedViewer && mentionedSet.has(normalizedViewer)) {
      return { allowed: true };
    }

    return {
      allowed: false,
      reason: `Only people mentioned by ${authorHandle} can reply.`,
    };
  }

  // audience === "following"
  if (!params.viewerId) {
    return {
      allowed: false,
      reason: `Only people ${authorHandle} follows can reply.`,
    };
  }

  await connectToDatabase();

  const isFollowedByAuthor = await Follow.exists({
    follower: toObjectId(params.threadAuthorId),
    following: toObjectId(params.viewerId),
    status: "active",
  });

  if (isFollowedByAuthor) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `Only people ${authorHandle} follows can reply.`,
  };
}
