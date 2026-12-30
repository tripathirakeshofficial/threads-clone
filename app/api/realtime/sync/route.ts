import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { Types } from "mongoose";
import connectToDatabase from "@/database";
import User from "@/database/models/user.model";
import Conversation, {
  type ConversationStatus,
} from "@/database/models/conversation.model";
import Message from "@/database/models/message.model";
import { getUnreadActivityCount } from "@/database/actions/activity.actions";
import type { SyncSnapshot } from "@/lib/realtime/events";

type LeanConversation = {
  _id: Types.ObjectId;
  status?: ConversationStatus;
  unreadCounts?: Record<string, number> | Map<string, number>;
  updatedAt?: Date;
  lastMessageAt?: Date | null;
};

type LeanMessage = {
  _id: Types.ObjectId;
  createdAt?: Date;
};

export async function GET(req: NextRequest) {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const user = await User.findOne({ clerkId })
      .select("_id isDeactivated")
      .lean<{ _id: Types.ObjectId; isDeactivated?: boolean } | null>();

    if (!user || user.isDeactivated) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const userId = String(user._id);
    const conversationId = req.nextUrl.searchParams.get("conversationId");

    const conversations = (await Conversation.find({
      participants: user._id,
      status: { $ne: "declined" },
    })
      .select("_id status unreadCounts updatedAt lastMessageAt")
      .lean()) as unknown as LeanConversation[];

    let unreadConversations = 0;
    let latestTimestamp = 0;

    for (const conv of conversations) {
      const unreadMap =
        conv.unreadCounts instanceof Map
          ? conv.unreadCounts
          : new Map(Object.entries(conv.unreadCounts ?? {}));

      const count = Number(unreadMap.get(userId) ?? 0);
      if (conv.status === "pending") {
        unreadConversations += Math.max(count, 1);
      } else {
        unreadConversations += count;
      }

      const ts = new Date(conv.lastMessageAt ?? conv.updatedAt ?? 0).getTime();
      if (ts > latestTimestamp) {
        latestTimestamp = ts;
      }
    }

    const unreadActivity = await getUnreadActivityCount(userId);

    let threadMeta: {
      conversationId: string;
      lastMessageId: string | null;
      lastMessageAt: string | null;
    } | null = null;

    if (conversationId) {
      if (!Types.ObjectId.isValid(conversationId)) {
        return NextResponse.json(
          { error: "Invalid conversation ID" },
          { status: 400 },
        );
      }

      const isParticipant = conversations.some(
        (c) => String(c._id) === conversationId,
      );

      if (!isParticipant) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const convObjectId = new Types.ObjectId(conversationId);

      // Mark incoming messages in this thread as delivered when polled.
      await Message.updateMany(
        {
          conversationId: convObjectId,
          senderId: { $ne: user._id },
          deliveredTo: { $ne: user._id },
        },
        {
          $addToSet: { deliveredTo: user._id },
        },
      );

      const latestMsg = (await Message.findOne({
        conversationId: convObjectId,
        deletedAt: null,
      })
        .sort({ createdAt: -1 })
        .select("_id createdAt")
        .lean()) as unknown as LeanMessage | null;

      const msgTime = latestMsg?.createdAt
        ? new Date(latestMsg.createdAt).getTime()
        : 0;
      if (msgTime > latestTimestamp) {
        latestTimestamp = msgTime;
      }

      threadMeta = {
        conversationId,
        lastMessageId: latestMsg ? String(latestMsg._id) : null,
        lastMessageAt: latestMsg?.createdAt
          ? new Date(latestMsg.createdAt).toISOString()
          : null,
      };
    }

    const cursor = new Date(latestTimestamp || Date.now()).toISOString();

    const snapshot: SyncSnapshot & { threadMeta?: typeof threadMeta } = {
      cursor,
      unreadConversations,
      unreadActivity,
      threadMeta,
    };

    return NextResponse.json(snapshot, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("GET /api/realtime/sync failed:", error);
    return NextResponse.json(
      { error: "Failed to sync realtime state" },
      { status: 500 },
    );
  }
}
