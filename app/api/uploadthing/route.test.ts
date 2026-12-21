import { describe, expect, it, vi } from "vitest";

const { createRouteHandlerMock, getHandlerMock, postHandlerMock, mockRouter } =
  vi.hoisted(() => ({
    createRouteHandlerMock: vi.fn(),
    getHandlerMock: vi.fn(),
    postHandlerMock: vi.fn(),
    mockRouter: { media: {} },
  }));

vi.mock("uploadthing/next", () => ({
  createRouteHandler: createRouteHandlerMock,
}));

vi.mock("./core", () => ({
  ourFileRouter: mockRouter,
}));

describe("app/api/uploadthing/route", () => {
  it("creates and exports GET and POST handlers using ourFileRouter", async () => {
    vi.resetModules();
    createRouteHandlerMock.mockReturnValue({
      GET: getHandlerMock,
      POST: postHandlerMock,
    });

    const { GET, POST } = await import("@/app/api/uploadthing/route");

    expect(createRouteHandlerMock).toHaveBeenCalledTimes(1);
    expect(createRouteHandlerMock).toHaveBeenCalledWith({
      router: mockRouter,
    });
    expect(GET).toBe(getHandlerMock);
    expect(POST).toBe(postHandlerMock);
  });
});
