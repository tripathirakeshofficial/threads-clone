import { describe, expect, it } from "vitest";

import { ThreadValidation } from "@/lib/validations/thread";

describe("ThreadValidation", () => {
  it("accepts valid thread text with optional or null parentId", () => {
    const rootThread = ThreadValidation.safeParse({ text: "  Hello!  " });
    expect(rootThread.success).toBe(true);
    if (rootThread.success) {
      expect(rootThread.data.text).toBe("Hello!");
    }

    const reply = ThreadValidation.safeParse({
      text: "Replying",
      parentId: "507f1f77bcf86cd799439011",
    });
    expect(reply.success).toBe(true);

    const nullParent = ThreadValidation.safeParse({
      text: "Root",
      parentId: null,
    });
    expect(nullParent.success).toBe(true);
  });

  it("rejects whitespace-only text, overly long text, and invalid ObjectIds", () => {
    expect(ThreadValidation.safeParse({ text: "   " }).success).toBe(false);
    expect(ThreadValidation.safeParse({ text: "a".repeat(501) }).success).toBe(
      false,
    );
    expect(
      ThreadValidation.safeParse({ text: "Hi", parentId: "not-an-object-id" })
        .success,
    ).toBe(false);
  });
});
