import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { currentUserMock, createUploadthingMock, fMock } = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
  createUploadthingMock: vi.fn(),
  fMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: currentUserMock,
}));

vi.mock("uploadthing/next", () => ({
  createUploadthing: createUploadthingMock,
}));

interface CapturedMedia {
  config?: unknown;
  middleware?: () => Promise<{ userId: string }>;
  onUploadComplete?: (args: {
    metadata: { userId: string };
    file: { url: string };
  }) => Promise<void>;
}

describe("app/api/uploadthing/core", () => {
  let capturedMedia: CapturedMedia;

  const loadCore = async () => {
    vi.resetModules();
    return import("@/app/api/uploadthing/core");
  };

  beforeEach(() => {
    capturedMedia = {};
    currentUserMock.mockReset();

    fMock.mockImplementation((config: unknown) => {
      capturedMedia.config = config;

      return {
        middleware: vi.fn((fn: () => Promise<{ userId: string }>) => {
          capturedMedia.middleware = fn;

          return {
            onUploadComplete: vi.fn(
              (
                onComplete: (args: {
                  metadata: { userId: string };
                  file: { url: string };
                }) => Promise<void>,
              ) => {
                capturedMedia.onUploadComplete = onComplete;
                return { endpoint: "media" };
              },
            ),
          };
        }),
      };
    });

    createUploadthingMock.mockReturnValue(fMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("registers the media route with 4MB single-image limits", async () => {
    const { ourFileRouter } = await loadCore();

    expect(createUploadthingMock).toHaveBeenCalledTimes(1);
    expect(fMock).toHaveBeenCalledTimes(1);
    expect(capturedMedia.config).toEqual({
      image: { maxFileSize: "4MB", maxFileCount: 1 },
    });
    expect(ourFileRouter.media).toEqual({ endpoint: "media" });
  });

  it("returns the authenticated user's id from middleware", async () => {
    await loadCore();
    currentUserMock.mockResolvedValueOnce({ id: "user_123" });

    expect(capturedMedia.middleware).toBeDefined();
    await expect(capturedMedia.middleware!()).resolves.toEqual({
      userId: "user_123",
    });
    expect(currentUserMock).toHaveBeenCalledTimes(1);
  });

  it("throws Unauthorized from middleware when no user is signed in", async () => {
    await loadCore();
    currentUserMock.mockResolvedValueOnce(null);

    expect(capturedMedia.middleware).toBeDefined();
    await expect(capturedMedia.middleware!()).rejects.toThrow("Unauthorized");
  });

  it("logs userId and file url in onUploadComplete", async () => {
    await loadCore();
    const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    expect(capturedMedia.onUploadComplete).toBeDefined();
    await capturedMedia.onUploadComplete!({
      metadata: { userId: "user_123" },
      file: { url: "https://utfs.io/f/avatar.png" },
    });

    expect(consoleLogSpy).toHaveBeenNthCalledWith(
      1,
      "Upload complete for userId:",
      "user_123",
    );
    expect(consoleLogSpy).toHaveBeenNthCalledWith(
      2,
      "file url",
      "https://utfs.io/f/avatar.png",
    );
  });
});
