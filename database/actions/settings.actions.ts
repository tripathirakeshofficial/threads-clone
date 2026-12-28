import { Types } from "mongoose";

import connectToDatabase from "@/database";
import Follow from "@/database/models/follow.model";
import User, {
  type AllowMentionsOption,
  type DefaultFeedOption,
  type IContentPreferences,
  type INotificationPreferences,
  type ReplyAudienceOption,
} from "@/database/models/user.model";

export interface InteractionControlsState {
  allowMentions: AllowMentionsOption;
  defaultReplyAudience: ReplyAudienceOption;
  hideCounts: boolean;
}

export interface UpdateInteractionControlsPayload {
  allowMentions?: AllowMentionsOption;
  defaultReplyAudience?: ReplyAudienceOption;
  hideCounts?: boolean;
}

export interface NotificationPreferencesState extends INotificationPreferences {}

export type UpdateNotificationPreferencesPayload =
  Partial<INotificationPreferences>;

export interface ContentPreferencesState extends IContentPreferences {}

export type UpdateContentPreferencesPayload = Partial<IContentPreferences>;

export interface ReplyPermissionResult {
  allowed: boolean;
  reason?: string;
}

export const DEFAULT_INTERACTION_CONTROLS: InteractionControlsState = {
  allowMentions: "everyone",
  defaultReplyAudience: "everyone",
  hideCounts: false,
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferencesState = {
  pauseAll: false,
  follows: true,
  followRequests: true,
  likes: true,
  replies: true,
  mentions: true,
  communities: true,
  messages: true,
};

export const DEFAULT_CONTENT_PREFERENCES: ContentPreferencesState = {
  defaultFeed: "for_you",
  hideSensitiveMedia: false,
  hiddenWords: [],
};

const toObjectId = (id: string | Types.ObjectId): Types.ObjectId =>
  id instanceof Types.ObjectId ? id : new Types.ObjectId(id);

const normalizeControls = (
  doc?: {
    allowMentions?: AllowMentionsOption;
    defaultReplyAudience?: ReplyAudienceOption;
    hideCounts?: boolean;
  } | null,
): InteractionControlsState => ({
  allowMentions:
    doc?.allowMentions ?? DEFAULT_INTERACTION_CONTROLS.allowMentions,
  defaultReplyAudience:
    doc?.defaultReplyAudience ??
    DEFAULT_INTERACTION_CONTROLS.defaultReplyAudience,
  hideCounts: Boolean(
    doc?.hideCounts ?? DEFAULT_INTERACTION_CONTROLS.hideCounts,
  ),
});

const normalizeNotificationPreferences = (
  doc?: Partial<INotificationPreferences> | null,
): NotificationPreferencesState => ({
  pauseAll: Boolean(doc?.pauseAll ?? DEFAULT_NOTIFICATION_PREFERENCES.pauseAll),
  follows: Boolean(doc?.follows ?? DEFAULT_NOTIFICATION_PREFERENCES.follows),
  followRequests: Boolean(
    doc?.followRequests ?? DEFAULT_NOTIFICATION_PREFERENCES.followRequests,
  ),
  likes: Boolean(doc?.likes ?? DEFAULT_NOTIFICATION_PREFERENCES.likes),
  replies: Boolean(doc?.replies ?? DEFAULT_NOTIFICATION_PREFERENCES.replies),
  mentions: Boolean(doc?.mentions ?? DEFAULT_NOTIFICATION_PREFERENCES.mentions),
  communities: Boolean(
    doc?.communities ?? DEFAULT_NOTIFICATION_PREFERENCES.communities,
  ),
  messages: Boolean(doc?.messages ?? DEFAULT_NOTIFICATION_PREFERENCES.messages),
});

const normalizeContentPreferences = (
  doc?: Partial<IContentPreferences> | null,
): ContentPreferencesState => ({
  defaultFeed: (doc?.defaultFeed ??
    DEFAULT_CONTENT_PREFERENCES.defaultFeed) as DefaultFeedOption,
  hideSensitiveMedia: Boolean(
    doc?.hideSensitiveMedia ?? DEFAULT_CONTENT_PREFERENCES.hideSensitiveMedia,
  ),
  hiddenWords: Array.isArray(doc?.hiddenWords)
    ? Array.from(
        new Set(
          doc.hiddenWords
            .map((word) => String(word).trim().toLowerCase())
            .filter(Boolean),
        ),
      )
    : [],
});

export async function getUserInteractionControls(
  userIdInput: string | Types.ObjectId,
): Promise<InteractionControlsState | null> {
  await connectToDatabase();

  const user = await User.findById(toObjectId(userIdInput))
    .select("allowMentions defaultReplyAudience hideCounts")
    .lean<{
      allowMentions?: AllowMentionsOption;
      defaultReplyAudience?: ReplyAudienceOption;
      hideCounts?: boolean;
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
  if (payload.hideCounts !== undefined) {
    updateDoc.hideCounts = payload.hideCounts;
  }

  const updated = await User.findByIdAndUpdate(
    toObjectId(userIdInput),
    { $set: updateDoc },
    { new: true, runValidators: true },
  )
    .select("allowMentions defaultReplyAudience hideCounts")
    .lean<{
      allowMentions?: AllowMentionsOption;
      defaultReplyAudience?: ReplyAudienceOption;
      hideCounts?: boolean;
    } | null>();

  if (!updated) {
    return null;
  }

  return normalizeControls(updated);
}

export async function getUserNotificationPreferences(
  userIdInput: string | Types.ObjectId,
): Promise<NotificationPreferencesState | null> {
  await connectToDatabase();

  const user = await User.findById(toObjectId(userIdInput))
    .select("notificationPreferences")
    .lean<{
      notificationPreferences?: Partial<INotificationPreferences>;
    } | null>();

  if (!user) {
    return null;
  }

  return normalizeNotificationPreferences(user.notificationPreferences);
}

export async function updateUserNotificationPreferences(
  userIdInput: string | Types.ObjectId,
  payload: UpdateNotificationPreferencesPayload,
): Promise<NotificationPreferencesState | null> {
  await connectToDatabase();

  const updateDoc: Record<string, boolean> = {};
  (
    Object.keys(DEFAULT_NOTIFICATION_PREFERENCES) as Array<
      keyof INotificationPreferences
    >
  ).forEach((key) => {
    if (payload[key] !== undefined) {
      updateDoc[`notificationPreferences.${key}`] = payload[key] as boolean;
    }
  });

  const updated = await User.findByIdAndUpdate(
    toObjectId(userIdInput),
    { $set: updateDoc },
    { new: true, runValidators: true },
  )
    .select("notificationPreferences")
    .lean<{
      notificationPreferences?: Partial<INotificationPreferences>;
    } | null>();

  if (!updated) {
    return null;
  }

  return normalizeNotificationPreferences(updated.notificationPreferences);
}

export async function getUserContentPreferences(
  userIdInput: string | Types.ObjectId,
): Promise<ContentPreferencesState | null> {
  await connectToDatabase();

  const user = await User.findById(toObjectId(userIdInput))
    .select("contentPreferences")
    .lean<{
      contentPreferences?: Partial<IContentPreferences>;
    } | null>();

  if (!user) {
    return null;
  }

  return normalizeContentPreferences(user.contentPreferences);
}

export async function updateUserContentPreferences(
  userIdInput: string | Types.ObjectId,
  payload: UpdateContentPreferencesPayload,
): Promise<ContentPreferencesState | null> {
  await connectToDatabase();

  const updateDoc: Record<string, unknown> = {};
  if (payload.defaultFeed !== undefined) {
    updateDoc["contentPreferences.defaultFeed"] = payload.defaultFeed;
  }
  if (payload.hideSensitiveMedia !== undefined) {
    updateDoc["contentPreferences.hideSensitiveMedia"] =
      payload.hideSensitiveMedia;
  }
  if (payload.hiddenWords !== undefined) {
    updateDoc["contentPreferences.hiddenWords"] = Array.from(
      new Set(
        payload.hiddenWords
          .map((word) => word.trim().toLowerCase())
          .filter(Boolean),
      ),
    );
  }

  const updated = await User.findByIdAndUpdate(
    toObjectId(userIdInput),
    { $set: updateDoc },
    { new: true, runValidators: true },
  )
    .select("contentPreferences")
    .lean<{
      contentPreferences?: Partial<IContentPreferences>;
    } | null>();

  if (!updated) {
    return null;
  }

  return normalizeContentPreferences(updated.contentPreferences);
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
