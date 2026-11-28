import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import Like from "@/database/models/like.model";
import Thread from "@/database/models/thread.model";

export interface ThreadRecord {
  _id: Types.ObjectId;
  text: string;
  createdAt: Date;
  updatedAt: Date;
  parentId: Types.ObjectId | null;
  author: {
    _id: Types.ObjectId;
    name: string;
    username: string;
    image: string;
  } | null;
}

// Create a thread or reply using the authenticated user's MongoDB ID.
export async function createThread(data: {
  text: string;
  authorId: Types.ObjectId;
  parentId?: Types.ObjectId | null;
}) {
  await connectToDatabase();

  return Thread.create({
    text: data.text,
    author: data.authorId,
    parentId: data.parentId ?? null,
  });
}

// Retrieve top-level threads with their author details.
export async function getFeedThreads(): Promise<ThreadRecord[]> {
  await connectToDatabase();

  return Thread.find({ parentId: null })
    .sort({ createdAt: -1 })
    .populate("author", "name username image")
    .lean<ThreadRecord[]>();
}

// Retrieve a thread with its author's public profile details.
export async function getThreadById(
  threadId: string,
): Promise<ThreadRecord | null> {
  await connectToDatabase();

  return Thread.findById(threadId)
    .populate("author", "name username image")
    .lean<ThreadRecord | null>();
}

// Retrieve replies for a thread in chronological order.
export async function getThreadReplies(
  parentId: string,
): Promise<ThreadRecord[]> {
  await connectToDatabase();

  return Thread.find({ parentId })
    .sort({ createdAt: 1 })
    .populate("author", "name username image")
    .lean<ThreadRecord[]>();
}

// Delete a thread, its direct replies, and their associated likes.
export async function deleteThread(threadId: Types.ObjectId) {
  await connectToDatabase();

  const threadsToDelete = await Thread.find({
    $or: [{ _id: threadId }, { parentId: threadId }],
  })
    .select("_id")
    .lean();

  const threadIds = threadsToDelete.map((thread) => thread._id);

  if (threadIds.length === 0) {
    return { deletedCount: 0 };
  }

  // Remove likes before deleting their associated threads.
  await Like.deleteMany({
    threadId: { $in: threadIds },
  });

  return Thread.deleteMany({
    _id: { $in: threadIds },
  });
}
