import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

// Load environment variables before importing modules that read them.
process.loadEnvFile(".env.local");

// Prevent Mongoose from creating schema indexes before the migration finishes.
mongoose.set("autoIndex", false);

const BATCH_SIZE = 100;

// Generate a cryptographically secure, URL-safe public identifier.
const generatePublicId = (): string => randomBytes(12).toString("base64url");

const backfillThreadPublicIds = async (): Promise<void> => {
  // Import after loading environment variables and disabling auto-indexing.
  const [{ default: connectToDatabase }, { default: Thread }] =
    await Promise.all([
      import("../../database/index.ts"),
      import("../../database/models/thread.model.ts"),
    ]);

  await connectToDatabase();

  const collection = Thread.collection;

  const missingPublicIdFilter = {
    $or: [
      { publicId: { $exists: false } },
      { publicId: null },
      { publicId: "" },
    ],
  };

  // Stop before modifying records if existing public IDs are duplicated.
  const duplicateIds = await collection
    .aggregate([
      {
        $match: {
          publicId: { $type: "string", $ne: "" },
        },
      },
      {
        $group: {
          _id: "$publicId",
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
      { $limit: 5 },
    ])
    .toArray();

  if (duplicateIds.length > 0) {
    throw new Error(
      `Existing duplicate public IDs found: ${JSON.stringify(duplicateIds)}`,
    );
  }

  let migratedCount = 0;

  while (true) {
    const threads = await collection
      .find(missingPublicIdFilter, {
        projection: { _id: 1 },
      })
      .limit(BATCH_SIZE)
      .toArray();

    if (threads.length === 0) {
      break;
    }

    for (const thread of threads) {
      let assigned = false;

      // Retry only when MongoDB reports a duplicate-key collision.
      for (let attempt = 0; attempt < 5; attempt++) {
        const publicId = generatePublicId();

        try {
          const result = await collection.updateOne(
            {
              _id: thread._id,
              ...missingPublicIdFilter,
            },
            {
              $set: { publicId },
            },
          );

          if (result.modifiedCount === 1) {
            migratedCount++;
            assigned = true;
            break;
          }

          // Another process may already have assigned this record.
          if (result.matchedCount === 0) {
            assigned = true;
            break;
          }

          throw new Error(`Unexpected update result for thread ${thread._id}`);
        } catch (error) {
          if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === 11000
          ) {
            continue;
          }

          throw error;
        }
      }

      if (!assigned) {
        throw new Error(
          `Could not assign a unique public ID to thread ${thread._id}`,
        );
      }
    }

    console.log(`Migrated ${migratedCount} records so far.`);
  }

  // Verify that no records remain without public IDs.
  const remainingCount = await collection.countDocuments(missingPublicIdFilter);

  if (remainingCount > 0) {
    throw new Error(`${remainingCount} records are still missing public IDs.`);
  }

  // Enforce uniqueness only after the backfill has completed.
  await collection.createIndex(
    { publicId: 1 },
    { unique: true, name: "publicId_unique" },
  );

  console.log(
    `Migration completed successfully. Updated ${migratedCount} records.`,
  );
};

backfillThreadPublicIds()
  .catch((error) => {
    console.error("Thread public ID migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
