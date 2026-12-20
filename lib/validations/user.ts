import * as z from "zod";

export const UserValidation = z.object({
  profile_photo: z.string().trim().url(),
  name: z.string().trim().min(3).max(30),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Username can only contain letters, numbers, and underscores",
    )
    .transform((value) => value.toLowerCase()),
  bio: z.string().trim().max(1000).default(""),
});
