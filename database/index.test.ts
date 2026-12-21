import type mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.unmock("@/database");

const { connectMock } = vi.hoisted(() => ({
  connectMock: vi.fn(),
}));

vi.mock("mongoose", () => ({
  default: {
    connect: connectMock,
  },
}));

const createDeferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
};

describe("database/index", () => {
  const originalMongoUri = process.env.MONGODB_URI;
  const fakeConnection = {
    connection: { readyState: 1 },
  } as unknown as typeof mongoose;

  beforeEach(() => {
    vi.resetModules();
    connectMock.mockReset();
    delete globalThis.mongooseCache;
    process.env.MONGODB_URI = "mongodb://localhost:27017/threads-test";
  });

  afterEach(() => {
    delete globalThis.mongooseCache;

    if (originalMongoUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalMongoUri;
    }
  });

  it("throws when MONGODB_URI is missing or empty", async () => {
    delete process.env.MONGODB_URI;

    await expect(import("@/database")).rejects.toThrow(
      "Missing MONGODB_URI environment variable",
    );

    vi.resetModules();
    process.env.MONGODB_URI = "";

    await expect(import("@/database")).rejects.toThrow(
      "Missing MONGODB_URI environment variable",
    );
  });

  it("connects with bufferCommands disabled and reuses the cached connection on subsequent calls", async () => {
    connectMock.mockResolvedValueOnce(fakeConnection);

    const { default: connectToDatabase } = await import("@/database");

    const first = await connectToDatabase();
    const second = await connectToDatabase();

    expect(first).toBe(fakeConnection);
    expect(second).toBe(fakeConnection);
    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(connectMock).toHaveBeenCalledWith(
      "mongodb://localhost:27017/threads-test",
      { bufferCommands: false },
    );
    expect(globalThis.mongooseCache?.conn).toBe(fakeConnection);
  });

  it("reuses a pre-existing globalThis.mongooseCache connection without calling mongoose.connect", async () => {
    globalThis.mongooseCache = {
      conn: fakeConnection,
      promise: Promise.resolve(fakeConnection),
    };

    const { default: connectToDatabase } = await import("@/database");

    const conn = await connectToDatabase();

    expect(conn).toBe(fakeConnection);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("deduplicates concurrent calls while a connection promise is in flight", async () => {
    const deferred = createDeferred<typeof mongoose>();
    connectMock.mockReturnValueOnce(deferred.promise);

    const { default: connectToDatabase } = await import("@/database");

    const firstPromise = connectToDatabase();
    const secondPromise = connectToDatabase();

    expect(connectMock).toHaveBeenCalledTimes(1);

    deferred.resolve(fakeConnection);

    await expect(Promise.all([firstPromise, secondPromise])).resolves.toEqual([
      fakeConnection,
      fakeConnection,
    ]);
    expect(globalThis.mongooseCache?.conn).toBe(fakeConnection);
  });

  it("resets the cached promise on connection failure and allows a retry to succeed", async () => {
    const connectionError = new Error("Connection failed");
    connectMock
      .mockRejectedValueOnce(connectionError)
      .mockResolvedValueOnce(fakeConnection);

    const { default: connectToDatabase } = await import("@/database");

    await expect(connectToDatabase()).rejects.toThrow("Connection failed");
    expect(globalThis.mongooseCache?.conn).toBeNull();
    expect(globalThis.mongooseCache?.promise).toBeNull();

    const recovered = await connectToDatabase();

    expect(recovered).toBe(fakeConnection);
    expect(connectMock).toHaveBeenCalledTimes(2);
    expect(globalThis.mongooseCache?.conn).toBe(fakeConnection);
  });
});
