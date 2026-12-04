
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import connectToDatabase from "../database/index.ts";
import Like from "../database/models/like.model.ts";
import Thread from "../database/models/thread.model.ts";
import User from "../database/models/user.model.ts";

// Restrict this script to the dedicated development database.
const EXPECTED_DATABASE = "threads_clone_dev";
const SEED_PREFIX = "threads-clone-search-seed";

// Enough matching records to test pagination beyond the first page.
const PEOPLE_COUNT = 25;
const USERNAME_COUNT = 25;
const THREAD_COUNT = 25;
const REPLY_COUNT = 10;
const LIKE_COUNT = 30;

const generatePublicId = (): string => randomBytes(12).toString("base64url");

const mongodbUri = process.env.MONGODB_URI;

if (!mongodbUri) {
  throw new Error("MONGODB_URI is missing.");
}

const databaseName = new URL(mongodbUri).pathname.replace(/^\/|\/$/g, "");

if (databaseName !== EXPECTED_DATABASE) {
  throw new Error(
    `Unsafe database target: expected ${EXPECTED_DATABASE}, received ${databaseName || "unknown"}.`,
  );
}

interface SeedUser {
  clerkId: string;
  username: string;
  name: string;
  bio: string;
  image: string;
}

const createPeopleUsers = (): SeedUser[] =>
  Array.from({ length: PEOPLE_COUNT }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");

    return {
      clerkId: `${SEED_PREFIX}-person-${number}`,
      username: `seedperson${number}`,
      name: `Search Person ${number}`,
      bio: "Development search pagination test account.",
      image: `https://i.pravatar.cc/150?img=${index + 1}`,
    };
  });

const createUsernameUsers = (): SeedUser[] =>
  Array.from({ length: USERNAME_COUNT }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");

    // Use verified alternative IDs for the five affected accounts.
    const imageId = index >= 20 ? index + 6 : index + 51;

    return {
      clerkId: `${SEED_PREFIX}-username-${number}`,
      username: `searchmember${number}`,
      name: `Test Member ${number}`,
      bio: "Development username search test account.",
      image: `https://i.pravatar.cc/150?img=${imageId}`,
    };
  });

const upsertUsers = async (
  seedUsers: SeedUser[],
): Promise<mongoose.Types.ObjectId[]> => {
  const userIds: mongoose.Types.ObjectId[] = [];

  for (const seedUser of seedUsers) {
    const { image, ...userFields } = seedUser;

    const user = await User.findOneAndUpdate(
      { clerkId: seedUser.clerkId },
      {
        // Refresh only the avatar of an existing seeded account.
        $set: { image },

        // Populate the remaining fields only when creating a new account.
        $setOnInsert: userFields,
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      },
    );

    if (!user) {
      throw new Error(`Failed to create or retrieve ${seedUser.username}.`);
    }

    userIds.push(user._id);
  }

  return userIds;
};

const upsertTopLevelThreads = async (
  authorIds: mongoose.Types.ObjectId[],
): Promise<mongoose.Types.ObjectId[]> => {
  const threadIds: mongoose.Types.ObjectId[] = [];

  for (let index = 0; index < THREAD_COUNT; index++) {
    const number = String(index + 1).padStart(2, "0");

    const text = `[${SEED_PREFIX}] Search pagination test thread ${number}.`;

    // Find an existing seeded thread before creating a new one.
    let thread = await Thread.findOne({
      text,
      author: authorIds[index % authorIds.length],
      parentId: null,
    });

    if (!thread) {
      thread = await Thread.create({
        publicId: generatePublicId(),
        text,
        author: authorIds[index % authorIds.length],
        parentId: null,
      });
    }

    threadIds.push(thread._id);
  }

  return threadIds;
};

const upsertReplies = async (
  authorIds: mongoose.Types.ObjectId[],
  threadIds: mongoose.Types.ObjectId[],
): Promise<void> => {
  for (let index = 0; index < REPLY_COUNT; index++) {
    const number = String(index + 1).padStart(2, "0");
    const parentId = threadIds[index % threadIds.length];
    const authorId = authorIds[(index + 25) % authorIds.length];

    const text = `[${SEED_PREFIX}] Search test reply ${number}.`;

    const existingReply = await Thread.findOne({
      text,
      author: authorId,
      parentId,
    });

    if (!existingReply) {
      await Thread.create({
        publicId: generatePublicId(),
        text,
        author: authorId,
        parentId,
      });
    }
  }
};

const upsertLikes = async (
  userIds: mongoose.Types.ObjectId[],
  threadIds: mongoose.Types.ObjectId[],
): Promise<void> => {
  for (let index = 0; index < LIKE_COUNT; index++) {
    const userId = userIds[index % userIds.length];
    const threadId = threadIds[index % threadIds.length];

    // The model's unique index prevents duplicate user/thread likes.
    await Like.updateOne(
      { userId, threadId },
      {
        $setOnInsert: {
          userId,
          threadId,
        },
      },
      { upsert: true },
    );
  }
};

const seedDatabase = async (): Promise<void> => {
  try {
    await connectToDatabase();

    const connectedDatabase = mongoose.connection.name;

    if (connectedDatabase !== EXPECTED_DATABASE) {
      throw new Error(
        `Connected to unexpected database: ${connectedDatabase || "unknown"}.`,
      );
    }

    console.log("Connected database:", connectedDatabase);
    console.log("Starting development search-data seed...");

    const peopleUsers = createPeopleUsers();
    const usernameUsers = createUsernameUsers();
    const allSeedUsers = [...peopleUsers, ...usernameUsers];

    const userIds = await upsertUsers(allSeedUsers);

    const threadIds = await upsertTopLevelThreads(
      userIds.slice(0, PEOPLE_COUNT),
    );

    await upsertReplies(userIds, threadIds);
    await upsertLikes(userIds, threadIds);

    const seedClerkIds = allSeedUsers.map((user) => user.clerkId);

    const seededUsers = await User.countDocuments({
      clerkId: { $in: seedClerkIds },
    });

    const seededThreads = await Thread.countDocuments({
      text: {
        $regex: `^\\[${SEED_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]`,
      },
    });

    const seededLikes = await Like.countDocuments({
      userId: { $in: userIds },
      threadId: { $in: threadIds },
    });

    console.log("\nSeed completed successfully.");
    console.log("Seeded users:", seededUsers);
    console.log("Seeded threads and replies:", seededThreads);
    console.log("Seeded likes:", seededLikes);
    console.log("\nNo existing unrelated records were deleted.");
  } finally {
    await mongoose.disconnect();
  }
};

await seedDatabase();
