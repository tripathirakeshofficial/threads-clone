import * as z from "zod";

// Validate Community information submitted during creation or editing.
export const CommunityValidation = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Community name must contain at least 3 characters")
      .max(50, "Community name cannot exceed 50 characters"),

    description: z
      .string()
      .trim()
      .max(1000, "Description cannot exceed 1000 characters")
      .optional()
      .default(""),

    image: z
      .union([z.url({ error: "Invalid Community image URL" }), z.literal("")])
      .default(""),

    rules: z
      .array(z.string().trim().min(1).max(300))
      .max(10, "A Community cannot have more than 10 rules")
      .optional()
      .default([]),

    visibility: z.enum(["public", "private"]),
  })
  .strict();

// Validate pagination and search parameters for Community listings.
export const CommunityListValidation = z
  .object({
    page: z.number().int().min(1).max(100000).default(1),
    limit: z.number().int().min(1).max(50).default(12),
    searchTerm: z.string().trim().max(100).default(""),
  })
  .strict();
