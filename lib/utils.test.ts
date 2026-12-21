import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cn,
  formatDateString,
  formatRelativeTime,
  formatThreadCount,
  isBase64Image,
} from "@/lib/utils";

describe("lib/utils", () => {
  describe("cn", () => {
    it("merges conditional and conflicting Tailwind classes", () => {
      expect(cn("px-2 py-1", false && "hidden", "px-4")).toBe("py-1 px-4");
    });
  });

  describe("isBase64Image", () => {
    it("accepts png, jpg, jpeg, gif, and webp base64 data URLs", () => {
      expect(isBase64Image("data:image/png;base64,abc123")).toBe(true);
      expect(isBase64Image("data:image/jpg;base64,abc123")).toBe(true);
      expect(isBase64Image("data:image/jpeg;base64,abc123")).toBe(true);
      expect(isBase64Image("data:image/gif;base64,abc123")).toBe(true);
      expect(isBase64Image("data:image/webp;base64,abc123")).toBe(true);
    });

    it("rejects unsupported mime types, regular URLs, and empty strings", () => {
      expect(isBase64Image("data:image/svg+xml;base64,abc123")).toBe(false);
      expect(isBase64Image("https://example.com/avatar.png")).toBe(false);
      expect(isBase64Image("")).toBe(false);
    });
  });

  describe("formatDateString", () => {
    it("formats a date string as time - short date", () => {
      const iso = "2026-06-15T14:30:00.000Z";
      const date = new Date(iso);
      const expectedDate = date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      const expectedTime = date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });

      expect(formatDateString(iso)).toBe(`${expectedTime} - ${expectedDate}`);
    });
  });

  describe("formatRelativeTime", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(now);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("returns an empty string for invalid dates", () => {
      expect(formatRelativeTime("not-a-date")).toBe("");
    });

    it("returns 'Just now' for future timestamps and timestamps under 1 minute", () => {
      expect(formatRelativeTime(new Date(now.getTime() + 10_000))).toBe(
        "Just now",
      );
      expect(formatRelativeTime(new Date(now.getTime() - 30_000))).toBe(
        "Just now",
      );
    });

    it("formats minutes, hours, and days accurately", () => {
      expect(formatRelativeTime(new Date(now.getTime() - 5 * 60_000))).toBe(
        "5m",
      );
      expect(
        formatRelativeTime(
          new Date(now.getTime() - 3 * 3_600_000).toISOString(),
        ),
      ).toBe("3h");
      expect(formatRelativeTime(new Date(now.getTime() - 4 * 86_400_000))).toBe(
        "4d",
      );
    });

    it("falls back to short month and day for dates 7+ days old", () => {
      const olderDate = new Date("2026-12-01T12:00:00.000Z");
      const expected = olderDate.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      });

      expect(formatRelativeTime(olderDate)).toBe(expected);
    });
  });

  describe("formatThreadCount", () => {
    it("formats zero, singular, and plural counts with zero-padding", () => {
      expect(formatThreadCount(0)).toBe("No Threads");
      expect(formatThreadCount(1)).toBe("01 Thread");
      expect(formatThreadCount(5)).toBe("05 Threads");
      expect(formatThreadCount(12)).toBe("12 Threads");
    });
  });
});
