import { currentUser } from "@clerk/nextjs/server";
import { createUploadthing, type FileRouter } from "uploadthing/next";

import { MAX_THREAD_IMAGES } from "@/lib/validations/thread";

const f = createUploadthing();

const getUser = async () => await currentUser();

export const ourFileRouter = {
  media: f({ image: { maxFileSize: "8MB", maxFileCount: 1 } })
    .middleware(async () => {
      const user = await getUser();

      if (!user) throw new Error("Unauthorized");

      return { userId: user.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      console.log("Upload complete for userId:", metadata.userId);
      console.log("file url", file.url);
    }),

  threadMedia: f({
    // UploadThing expects preset size strings (e.g., 4MB -> 8MB) rather than 6MB.
    image: { maxFileSize: "8MB", maxFileCount: MAX_THREAD_IMAGES },
  })
    .middleware(async () => {
      const user = await getUser();

      if (!user) throw new Error("Unauthorized");

      return { userId: user.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      console.log("Thread media uploaded for userId:", metadata.userId);
      console.log("file url", file.ufsUrl ?? file.url);
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
