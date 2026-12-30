import { beforeEach, describe, expect, it, vi } from "vitest";

const { clerkMiddlewareMock, middlewareHandlerMock } = vi.hoisted(() => ({
  clerkMiddlewareMock: vi.fn(),
  middlewareHandlerMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: clerkMiddlewareMock,
}));

describe("proxy", () => {
  beforeEach(() => {
    vi.resetModules();
    clerkMiddlewareMock.mockReset();
    clerkMiddlewareMock.mockReturnValue(middlewareHandlerMock);
  });

  it("exports the clerkMiddleware handler and expected route matcher config", async () => {
    const proxyModule = await import("@/proxy");

    expect(clerkMiddlewareMock).toHaveBeenCalledTimes(1);
    expect(clerkMiddlewareMock).toHaveBeenCalledWith(expect.any(Function), {
      signInUrl: "/sign-in",
      signUpUrl: "/sign-up",
    });

    const [handler] = clerkMiddlewareMock.mock.calls[0] as [() => unknown];
    expect(handler()).toBeUndefined();

    expect(proxyModule.default).toBe(middlewareHandlerMock);
    expect(proxyModule.config).toEqual({
      matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
    });
  });
});
