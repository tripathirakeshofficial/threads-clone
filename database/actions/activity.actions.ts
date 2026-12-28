import { Types } from "mongoose";

import connectToDatabase from "@/database";
import CommunityMember from "@/database/models/community-member.model";
import Community from "@/database/models/community.model";
import Follow from "@/database/models/follow.model";
import Like from "@/database/models/like.model";
import Thread from "@/database/models/thread.model";
import User, {
  type INotificationPreferences,
} from "@/database/models/user.model";

export type ActivityFilter =
  | "all"
  | "follows"
  | "likes"
  | "replies"
  | "mentions"
  | "communities";

export type ActivityType =
  | "follow_request"
  | "follow_accepted"
  | "like"
  | "reply"
  | "mention"
  | "community_request"
  | "community_approved";

export interface ActivityActor {
  id: string;
  username: string;
  name: string;
  image: string;
}

export interface ActivityItem {
  id: string;
  type: ActivityType;
  actor: ActivityActor;
  createdAt: string;
  targetUrl: string;
  previewText?: string;
  community?: {
    id: string;
    publicId: string;
    name: string;
  };
  followContext?: {
    followerId: string;
  };
  communityRequestContext?: {
    communityId: string;
    requesterId: string;
  };
}

export interface ActivityFeedResult {
  items: ActivityItem[];
  nextCursor: string | null;
  hasMore: boolean;
}

interface RawUserLean {
  _id: Types.ObjectId;
  username: string;
  name: string;
  image: string;
}

interface RawThreadLean {
  _id: Types.ObjectId;
  publicId: string;
  text: string;
  author: Types.ObjectId;
  parentId?: Types.ObjectId | null;
  createdAt: Date;
}

interface RawCommunityLean {
  _id: Types.ObjectId;
  publicId: string;
  name: string;
  ownerId: Types.ObjectId;
}

interface RawCommunityMemberLean {
  _id: Types.ObjectId;
  communityId: Types.ObjectId;
  userId: Types.ObjectId;
  role: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

const DEFAULT_PREFS: INotificationPreferences = {
  pauseAll: false,
  follows: true,
  followRequests: true,
  likes: true,
  replies: true,
  mentions: true,
  communities: true,
  messages: true,
};

const resolvePrefs = (
  prefs?: Partial<INotificationPreferences> | null,
): INotificationPreferences => ({
  pauseAll: Boolean(prefs?.pauseAll ?? DEFAULT_PREFS.pauseAll),
  follows: Boolean(prefs?.follows ?? DEFAULT_PREFS.follows),
  followRequests: Boolean(
    prefs?.followRequests ?? DEFAULT_PREFS.followRequests,
  ),
  likes: Boolean(prefs?.likes ?? DEFAULT_PREFS.likes),
  replies: Boolean(prefs?.replies ?? DEFAULT_PREFS.replies),
  mentions: Boolean(prefs?.mentions ?? DEFAULT_PREFS.mentions),
  communities: Boolean(prefs?.communities ?? DEFAULT_PREFS.communities),
  messages: Boolean(prefs?.messages ?? DEFAULT_PREFS.messages),
});

const toObjectId = (id: string | Types.ObjectId): Types.ObjectId => {
  return id instanceof Types.ObjectId ? id : new Types.ObjectId(id);
};

const toActor = (user: RawUserLean): ActivityActor => ({
  id: String(user._id),
  username: user.username,
  name: user.name,
  image: user.image || "/assets/user.svg",
});

const truncate = (text: string, max = 140): string => {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
};

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function getActivityFeed(
  userIdInput: string | Types.ObjectId,
  options: {
    filter?: ActivityFilter;
    cursor?: string | null;
    limit?: number;
  } = {},
): Promise<ActivityFeedResult> {
  await connectToDatabase();

  const userId = toObjectId(userIdInput);
  const filter: ActivityFilter = options.filter ?? "all";
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const cursorDate = options.cursor ? new Date(options.cursor) : null;
  const hasValidCursor =
    cursorDate !== null && !Number.isNaN(cursorDate.getTime());

  const currentUser = await User.findById(userId)
    .select("_id username notificationPreferences")
    .lean<{
      _id: Types.ObjectId;
      username: string;
      notificationPreferences?: Partial<INotificationPreferences>;
    } | null>();

  if (!currentUser) {
    return { items: [], nextCursor: null, hasMore: false };
  }

  const prefs = resolvePrefs(currentUser.notificationPreferences);
  if (prefs.pauseAll) {
    return { items: [], nextCursor: null, hasMore: false };
  }

  const timeFilter = hasValidCursor ? { createdAt: { $lt: cursorDate } } : {};
  const includeFollowRequests =
    (filter === "all" || filter === "follows") && prefs.followRequests;
  const includeFollowAccepted =
    (filter === "all" || filter === "follows") && prefs.follows;
  const includeFollows = includeFollowRequests || includeFollowAccepted;
  const includeLikes = (filter === "all" || filter === "likes") && prefs.likes;
  const includeReplies =
    (filter === "all" || filter === "replies") && prefs.replies;
  const includeMentions =
    (filter === "all" || filter === "mentions") && prefs.mentions;
  const includeCommunities =
    (filter === "all" || filter === "communities") && prefs.communities;

  const candidateLimit = limit * 2;
  const items: ActivityItem[] = [];

  // 1. Follow requests & accepted follows
  if (includeFollows) {
    const allowedStatuses: Array<"pending" | "active"> = [];
    if (includeFollowRequests) allowedStatuses.push("pending");
    if (includeFollowAccepted) allowedStatuses.push("active");

    const follows = await Follow.find({
      following: userId,
      status: { $in: allowedStatuses },
      ...timeFilter,
    })
      .sort({ createdAt: -1 })
      .limit(candidateLimit)
      .lean<
        {
          _id: Types.ObjectId;
          follower: Types.ObjectId;
          status: "pending" | "active";
          createdAt: Date;
        }[]
      >();

    if (follows.length > 0) {
      const followerIds = follows.map((f) => f.follower);
      const actors = await User.find({ _id: { $in: followerIds } })
        .select("_id username name image")
        .lean<RawUserLean[]>();
      const actorMap = new Map(actors.map((a) => [String(a._id), a]));

      for (const f of follows) {
        const actor = actorMap.get(String(f.follower));
        if (!actor) continue;

        items.push({
          id: `follow:${String(f._id)}`,
          type: f.status === "pending" ? "follow_request" : "follow_accepted",
          actor: toActor(actor),
          createdAt: new Date(f.createdAt).toISOString(),
          targetUrl: `/@${actor.username}`,
          ...(f.status === "pending"
            ? { followContext: { followerId: String(actor._id) } }
            : {}),
        });
      }
    }
  }

  // Fetch user's threads once if likes or replies are requested
  let userThreads: RawThreadLean[] = [];
  let userThreadMap = new Map<string, RawThreadLean>();
  if (includeLikes || includeReplies) {
    userThreads = await Thread.find({ author: userId })
      .select("_id publicId text author parentId createdAt")
      .lean<RawThreadLean[]>();
    userThreadMap = new Map(userThreads.map((t) => [String(t._id), t]));
  }

  const userThreadIds = userThreads.map((t) => t._id);

  // 2. Likes on user's threads
  if (includeLikes && userThreadIds.length > 0) {
    const likes = await Like.find({
      thread: { $in: userThreadIds },
      user: { $ne: userId },
      ...timeFilter,
    })
      .sort({ createdAt: -1 })
      .limit(candidateLimit)
      .lean<
        {
          _id: Types.ObjectId;
          user: Types.ObjectId;
          thread: Types.ObjectId;
          createdAt: Date;
        }[]
      >();

    if (likes.length > 0) {
      const likerIds = likes.map((l) => l.user);
      const actors = await User.find({ _id: { $in: likerIds } })
        .select("_id username name image")
        .lean<RawUserLean[]>();
      const actorMap = new Map(actors.map((a) => [String(a._id), a]));

      for (const l of likes) {
        const actor = actorMap.get(String(l.user));
        const thread = userThreadMap.get(String(l.thread));
        if (!actor || !thread) continue;

        items.push({
          id: `like:${String(l._id)}`,
          type: "like",
          actor: toActor(actor),
          createdAt: new Date(l.createdAt).toISOString(),
          targetUrl: `/@${currentUser.username}/thread/${thread.publicId}`,
          previewText: truncate(thread.text),
        });
      }
    }
  }

  // 3. Replies to user's threads
  if (includeReplies && userThreadIds.length > 0) {
    const replies = await Thread.find({
      parentId: { $in: userThreadIds },
      author: { $ne: userId },
      ...timeFilter,
    })
      .sort({ createdAt: -1 })
      .limit(candidateLimit)
      .select("_id publicId text author parentId createdAt")
      .lean<RawThreadLean[]>();

    if (replies.length > 0) {
      const authorIds = replies.map((r) => r.author);
      const actors = await User.find({ _id: { $in: authorIds } })
        .select("_id username name image")
        .lean<RawUserLean[]>();
      const actorMap = new Map(actors.map((a) => [String(a._id), a]));

      for (const r of replies) {
        const actor = actorMap.get(String(r.author));
        const parent = r.parentId
          ? userThreadMap.get(String(r.parentId))
          : undefined;
        if (!actor || !parent) continue;

        items.push({
          id: `reply:${String(r._id)}`,
          type: "reply",
          actor: toActor(actor),
          createdAt: new Date(r.createdAt).toISOString(),
          targetUrl: `/@${currentUser.username}/thread/${parent.publicId}`,
          previewText: truncate(r.text),
        });
      }
    }
  }

  // 4. Mentions of @username in threads/replies
  if (includeMentions) {
    const mentionRegex = new RegExp(
      `@${escapeRegex(currentUser.username)}(?![a-zA-Z0-9_])`,
      "i",
    );

    const mentionThreads = await Thread.find({
      author: { $ne: userId },
      text: mentionRegex,
      ...timeFilter,
    })
      .sort({ createdAt: -1 })
      .limit(candidateLimit)
      .select("_id publicId text author parentId createdAt")
      .lean<RawThreadLean[]>();

    if (mentionThreads.length > 0) {
      const authorIds = mentionThreads.map((m) => m.author);
      const actors = await User.find({ _id: { $in: authorIds } })
        .select("_id username name image")
        .lean<RawUserLean[]>();
      const actorMap = new Map(actors.map((a) => [String(a._id), a]));

      for (const m of mentionThreads) {
        const actor = actorMap.get(String(m.author));
        if (!actor) continue;

        items.push({
          id: `mention:${String(m._id)}`,
          type: "mention",
          actor: toActor(actor),
          createdAt: new Date(m.createdAt).toISOString(),
          targetUrl: `/@${actor.username}/thread/${m.publicId}`,
          previewText: truncate(m.text),
        });
      }
    }
  }

  // 5. Community join requests (for owned / admin / moderator communities)
  //    and approved community memberships (for the current user)
  if (includeCommunities) {
    const [ownedCommunities, modMemberships] = await Promise.all([
      Community.find({ ownerId: userId, status: "active" })
        .select("_id publicId name ownerId")
        .lean<RawCommunityLean[]>(),
      CommunityMember.find({
        userId,
        status: "active",
        role: { $in: ["admin", "moderator"] },
      })
        .select("communityId")
        .lean<{ communityId: Types.ObjectId }[]>(),
    ]);

    const managedCommIds = new Set<string>(
      ownedCommunities.map((c) => String(c._id)),
    );
    for (const m of modMemberships) {
      managedCommIds.add(String(m.communityId));
    }

    if (managedCommIds.size > 0) {
      const managedObjectIds = Array.from(managedCommIds).map(
        (id) => new Types.ObjectId(id),
      );
      const managedComms = await Community.find({
        _id: { $in: managedObjectIds },
        status: "active",
      })
        .select("_id publicId name ownerId")
        .lean<RawCommunityLean[]>();
      const commMap = new Map(managedComms.map((c) => [String(c._id), c]));

      const pendingRequests = await CommunityMember.find({
        communityId: { $in: managedObjectIds },
        status: "pending",
        ...timeFilter,
      })
        .sort({ createdAt: -1 })
        .limit(candidateLimit)
        .lean<RawCommunityMemberLean[]>();

      if (pendingRequests.length > 0) {
        const requesterIds = pendingRequests.map(
          (req: RawCommunityMemberLean) => req.userId,
        );
        const actors = await User.find({ _id: { $in: requesterIds } })
          .select("_id username name image")
          .lean<RawUserLean[]>();
        const actorMap = new Map(actors.map((a) => [String(a._id), a]));

        for (const req of pendingRequests) {
          const actor = actorMap.get(String(req.userId));
          const community = commMap.get(String(req.communityId));
          if (!actor || !community) continue;

          items.push({
            id: `community_request:${String(req._id)}`,
            type: "community_request",
            actor: toActor(actor),
            createdAt: new Date(req.createdAt).toISOString(),
            targetUrl: `/communities/${community.publicId}`,
            community: {
              id: String(community._id),
              publicId: community.publicId,
              name: community.name,
            },
            communityRequestContext: {
              communityId: String(community._id),
              requesterId: String(actor._id),
            },
          });
        }
      }
    }

    const approvedMemberships = await CommunityMember.find({
      userId,
      status: "active",
      role: { $nin: ["admin", "moderator"] },
      ...(hasValidCursor ? { updatedAt: { $lt: cursorDate } } : {}),
    })
      .sort({ updatedAt: -1 })
      .limit(candidateLimit)
      .lean<RawCommunityMemberLean[]>();

    if (approvedMemberships.length > 0) {
      const commIds = approvedMemberships.map(
        (req: RawCommunityMemberLean) => req.communityId,
      );
      const comms = await Community.find({ _id: { $in: commIds } })
        .select("_id publicId name ownerId")
        .lean<RawCommunityLean[]>();
      const commMap = new Map(comms.map((c) => [String(c._id), c]));

      const ownerIds: Types.ObjectId[] = [];
      for (const req of approvedMemberships) {
        const comm = commMap.get(String(req.communityId));
        if (comm?.ownerId) {
          ownerIds.push(comm.ownerId);
        }
      }

      const owners = await User.find({ _id: { $in: ownerIds } })
        .select("_id username name image")
        .lean<RawUserLean[]>();
      const ownerMap = new Map(owners.map((o) => [String(o._id), o]));

      for (const req of approvedMemberships) {
        const community = commMap.get(String(req.communityId));
        if (!community) continue;
        const actor = ownerMap.get(String(community.ownerId));
        if (!actor) continue;

        items.push({
          id: `community_approved:${String(req._id)}`,
          type: "community_approved",
          actor: toActor(actor),
          createdAt: new Date(req.updatedAt).toISOString(),
          targetUrl: `/communities/${community.publicId}`,
          community: {
            id: String(community._id),
            publicId: community.publicId,
            name: community.name,
          },
        });
      }
    }
  }

  // Sort newest first and apply cursor pagination
  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const hasMore = items.length > limit;
  const pageItems = hasMore ? items.slice(0, limit) : items;
  const nextCursor =
    hasMore && pageItems.length > 0
      ? pageItems[pageItems.length - 1].createdAt
      : null;

  return {
    items: pageItems,
    nextCursor,
    hasMore,
  };
}

export async function getUnreadActivityCount(
  userIdInput: string | Types.ObjectId,
): Promise<number> {
  await connectToDatabase();

  const userId = toObjectId(userIdInput);
  const user = await User.findById(userId)
    .select("readActivityIds notificationPreferences")
    .lean<{
      readActivityIds?: string[];
      notificationPreferences?: Partial<INotificationPreferences>;
    } | null>();

  if (!user) {
    return 0;
  }

  if (resolvePrefs(user.notificationPreferences).pauseAll) {
    return 0;
  }

  const readSet = new Set(user.readActivityIds ?? []);
  const feed = await getActivityFeed(userId, { filter: "all", limit: 50 });

  return feed.items.filter((item) => !readSet.has(item.id)).length;
}

export async function markActivityItemAsRead(
  userIdInput: string | Types.ObjectId,
  activityId: string,
): Promise<number> {
  await connectToDatabase();

  const userId = toObjectId(userIdInput);
  await User.updateOne(
    { _id: userId },
    { $addToSet: { readActivityIds: activityId } },
  );

  return getUnreadActivityCount(userId);
}

export async function markActivityAsRead(
  userIdInput: string | Types.ObjectId,
): Promise<Date> {
  await connectToDatabase();

  const userId = toObjectId(userIdInput);
  const now = new Date();
  const feed = await getActivityFeed(userId, { filter: "all", limit: 50 });
  const allIds = feed.items.map((item) => item.id);

  await User.updateOne(
    { _id: userId },
    {
      $set: { lastCheckedActivityAt: now },
      ...(allIds.length > 0
        ? { $addToSet: { readActivityIds: { $each: allIds } } }
        : {}),
    },
  );

  return now;
}
