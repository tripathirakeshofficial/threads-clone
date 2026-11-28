import "server-only";

import connectToDatabase from "@/database";
import Thread from "@/database/models/thread.model";
import { Types } from "mongoose";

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
export async function getFeedThreads() {
  await connectToDatabase();

  return Thread.find({ parentId: null })
    .sort({ createdAt: -1 })
    .populate("author", "name username image")
    .lean();
}

// Retrieve a thread with its author's public profile details.
export async function getThreadById(threadId: string) {
  await connectToDatabase();

  const thread = await Thread.findById(threadId)
    .populate("author", "name username image")
    .lean();

  return thread as unknown as {
    _id: Types.ObjectId;
    text: string;
    createdAt: Date;
    author: {
      _id: Types.ObjectId;
      name: string;
      username: string;
      image: string;
    } | null;
  } | null;
}

// Retrieve replies for a thread in chronological order.
export async function getThreadReplies(parentId: string) {
  await connectToDatabase();

  return Thread.find({ parentId })
    .sort({ createdAt: 1 })
    .populate("author", "name username image")
    .lean();
}

// Delete a thread and all its direct replies.
export async function deleteThread(threadId: Types.ObjectId) {
  await connectToDatabase();

  return Thread.deleteMany({
    $or: [{ _id: threadId }, { parentId: threadId }],
  });
}
