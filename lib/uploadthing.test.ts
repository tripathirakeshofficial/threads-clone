import { beforeEach, describe, expect, it, vi } from "vitest";

vi.unmock("@/lib/uploadthing");

const { generateReactHelpersMock, useUploadThingMock, uploadFilesMock } =
  vi.hoisted(() => ({
    generateReactHelpersMock: vi.fn(),
    useUploadThingMock: vi.fn(),
    uploadFilesMock: vi.fn(),
  }));

vi.mock("@uploadthing/react", () => ({
  generateReactHelpers: generateReactHelpersMock,
}));

describe("lib/uploadthing", () => {
  beforeEach(() => {
    vi.resetModules();
    generateReactHelpersMock.mockReset();
    generateReactHelpersMock.mockReturnValue({
      useUploadThing: useUploadThingMock,
      uploadFiles: uploadFilesMock,
    });
  });

  it("generates and exports useUploadThing and uploadFiles helpers", async () => {
    const { useUploadThing, uploadFiles } = await import("@/lib/uploadthing");

    expect(generateReactHelpersMock).toHaveBeenCalledTimes(1);
    expect(generateReactHelpersMock).toHaveBeenCalledWith();
    expect(useUploadThing).toBe(useUploadThingMock);
    expect(uploadFiles).toBe(uploadFilesMock);
  });
});
