import * as z from "zod";

export const MAX_THREAD_IMAGES = 5;

export const ThreadMediaSchema = z.object({
  url: z.string().trim().min(1, "Media URL is required"),
  key: z.string().trim().min(1, "Media key is required"),
});

// Validate text, optional media (up to 5 images), and optional parent/quoted/community references.
export const ThreadValidation = z
  .object({
    text: z
      .string()
      .trim()
      .max(500, "Thread text cannot exceed 500 characters")
      .default(""),

    media: z
      .array(ThreadMediaSchema)
      .max(
        MAX_THREAD_IMAGES,
        `You can upload up to ${MAX_THREAD_IMAGES} images`,
      )
      .default([]),

    parentId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid parent thread ID")
      .nullable()
      .optional(),

    quotedThreadId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid quoted thread ID")
      .nullable()
      .optional(),

    communityId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid community ID")
      .nullable()
      .optional(),
  })
  .refine((data) => data.text.trim().length > 0 || data.media.length > 0, {
    message: "Thread must include text or at least one image",
    path: ["text"],
  })
  .refine((data) => !(data.parentId && data.quotedThreadId), {
    message: "A reply cannot quote another thread",
    path: ["quotedThreadId"],
  });

export type ThreadMediaInput = z.infer<typeof ThreadMediaSchema>;
export type ThreadValidationInput = z.infer<typeof ThreadValidation>;
