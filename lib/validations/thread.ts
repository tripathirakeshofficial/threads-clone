import * as z from "zod";

// Validate text and the optional parent reference for a new thread or reply.
export const ThreadValidation = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Thread text cannot be empty")
    .max(500, "Thread text cannot exceed 500 characters"),

  parentId: z
    .string()
    .regex(/^[a-f\d]{24}$/i, "Invalid parent thread ID")
    .nullable()
    .optional(),
});
