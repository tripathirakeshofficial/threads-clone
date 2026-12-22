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

interface CapturedRoute {
  config?: unknown;
  middleware?: () => Promise<{ userId: string }>;
  onUploadComplete?: (args: {
    metadata: { userId: string };
    file: { url: string; ufsUrl?: string };
  }) => Promise<void>;
}

describe("app/api/uploadthing/core", () => {
  let capturedRoutes: CapturedRoute[];

  const loadCore = async () => {
    vi.resetModules();
    return import("@/app/api/uploadthing/core");
  };

  beforeEach(() => {
    capturedRoutes = [];
    currentUserMock.mockReset();
    fMock.mockReset();
    createUploadthingMock.mockReset();

    fMock.mockImplementation((config: unknown) => {
      const route: CapturedRoute = { config };
      const routeIndex = capturedRoutes.push(route) - 1;

      return {
        middleware: vi.fn((fn: () => Promise<{ userId: string }>) => {
          route.middleware = fn;

          return {
            onUploadComplete: vi.fn(
              (
                onComplete: (args: {
                  metadata: { userId: string };
                  file: { url: string; ufsUrl?: string };
                }) => Promise<void>,
              ) => {
                route.onUploadComplete = onComplete;
                return { endpoint: routeIndex === 0 ? "media" : "threadMedia" };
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

  it("registers media and threadMedia routes with expected image limits", async () => {
    const { ourFileRouter } = await loadCore();

    expect(createUploadthingMock).toHaveBeenCalledTimes(1);
    expect(fMock).toHaveBeenCalledTimes(2);
    expect(capturedRoutes[0]?.config).toEqual({
      image: { maxFileSize: "4MB", maxFileCount: 1 },
    });
    expect(capturedRoutes[1]?.config).toEqual({
      image: { maxFileSize: "4MB", maxFileCount: 5 },
    });
    expect(ourFileRouter.media).toEqual({ endpoint: "media" });
    expect(ourFileRouter.threadMedia).toEqual({ endpoint: "threadMedia" });
  });

  it("returns the authenticated user's id from middleware for both routes", async () => {
    await loadCore();
    currentUserMock
      .mockResolvedValueOnce({ id: "user_123" })
      .mockResolvedValueOnce({ id: "user_456" });

    await expect(capturedRoutes[0]?.middleware!()).resolves.toEqual({
      userId: "user_123",
    });
    await expect(capturedRoutes[1]?.middleware!()).resolves.toEqual({
      userId: "user_456",
    });
    expect(currentUserMock).toHaveBeenCalledTimes(2);
  });

  it("throws Unauthorized from middleware when no user is signed in", async () => {
    await loadCore();
    currentUserMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

    await expect(capturedRoutes[0]?.middleware!()).rejects.toThrow(
      "Unauthorized",
    );
    await expect(capturedRoutes[1]?.middleware!()).rejects.toThrow(
      "Unauthorized",
    );
  });

  it("logs userId and file url in media onUploadComplete", async () => {
    await loadCore();
    const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    await capturedRoutes[0]?.onUploadComplete!({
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

  it("logs userId and ufsUrl (or url fallback) in threadMedia onUploadComplete", async () => {
    await loadCore();
    const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    await capturedRoutes[1]?.onUploadComplete!({
      metadata: { userId: "user_123" },
      file: {
        url: "https://utfs.io/f/legacy.png",
        ufsUrl: "https://abc.ufs.sh/f/thread.png",
      },
    });

    expect(consoleLogSpy).toHaveBeenNthCalledWith(
      1,
      "Thread media uploaded for userId:",
      "user_123",
    );
    expect(consoleLogSpy).toHaveBeenNthCalledWith(
      2,
      "file url",
      "https://abc.ufs.sh/f/thread.png",
    );

    consoleLogSpy.mockClear();

    await capturedRoutes[1]?.onUploadComplete!({
      metadata: { userId: "user_456" },
      file: { url: "https://utfs.io/f/fallback.png" },
    });

    expect(consoleLogSpy).toHaveBeenNthCalledWith(
      1,
      "Thread media uploaded for userId:",
      "user_456",
    );
    expect(consoleLogSpy).toHaveBeenNthCalledWith(
      2,
      "file url",
      "https://utfs.io/f/fallback.png",
    );
  });
});
