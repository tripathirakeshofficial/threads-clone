import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMoreBookmarkedThreadsMock, threadCardMock } = vi.hoisted(() => ({
  fetchMoreBookmarkedThreadsMock: vi.fn(),
  threadCardMock: vi.fn(),
}));

vi.mock("@/lib/actions/bookmark.actions", () => ({
  fetchMoreBookmarkedThreads: fetchMoreBookmarkedThreadsMock,
}));

vi.mock("@/components/threads/ThreadCard", () => ({
  default: threadCardMock,
}));

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

let observerCallback: ObserverCallback | null = null;
const observeMock = vi.fn();
const disconnectMock = vi.fn();

class MockIntersectionObserver {
  constructor(cb: ObserverCallback) {
    observerCallback = cb;
  }
  observe = observeMock;
  disconnect = disconnectMock;
}

import InfiniteSavedFeed from "@/components/threads/InfiniteSavedFeed";

const makeThread = (id: string, text: string) =>
  ({
    id,
    publicId: `pub_${id}`,
    isReply: false,
    text,
    media: [],
    mentions: [],
    createdAt: new Date("2026-12-26T12:00:00.000Z"),
    authorId: "u1",
    currentUserId: "u2",
    community: null,
    likeCount: 0,
    isLiked: false,
    repostCount: 0,
    quoteCount: 0,
    isReposted: false,
    isBookmarked: true,
    canRepostOrQuote: true,
    hideCounts: false,
    followStatus: "none",
    replyCount: 0,
    latestReply: null,
    quotedThread: null,
    author: { name: "Alice", username: "alice", image: "" },
  }) as never;

describe("components/threads/InfiniteSavedFeed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observerCallback = null;
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    threadCardMock.mockImplementation(
      ({ id, text }: { id: string; text: string }) => (
        <article data-testid="saved-card" data-id={id}>
          {text}
        </article>
      ),
    );
  });

  it("renders custom empty message when initialThreads is empty", () => {
    render(
      <InfiniteSavedFeed
        initialThreads={[]}
        initialNextCursor={null}
        initialHasMore={false}
        emptyMessage="Nothing saved yet."
      />,
    );

    expect(screen.getByText("Nothing saved yet.")).toBeInTheDocument();
    expect(observeMock).not.toHaveBeenCalled();
  });

  it("loads more threads on intersection, deduplicates by id, and stops on failure", async () => {
    const cursor = { createdAt: "2026-12-26T12:00:00.000Z", id: "bm_1" };
    fetchMoreBookmarkedThreadsMock
      .mockResolvedValueOnce({
        success: true,
        threads: [makeThread("t1", "Duplicate"), makeThread("t2", "Second")],
        nextCursor: { createdAt: "2026-12-26T11:00:00.000Z", id: "bm_2" },
        hasMore: true,
      })
      .mockResolvedValueOnce({
        success: false,
        threads: [],
        nextCursor: null,
        hasMore: false,
      });

    render(
      <InfiniteSavedFeed
        initialThreads={[makeThread("t1", "First")]}
        initialNextCursor={cursor}
        initialHasMore={true}
        pageSize={5}
      />,
    );

    expect(observeMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      observerCallback?.([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(screen.getAllByTestId("saved-card")).toHaveLength(2);
    });
    expect(fetchMoreBookmarkedThreadsMock).toHaveBeenCalledWith(cursor, 5);
    expect(threadCardMock.mock.calls[0]?.[0]).toMatchObject({
      id: "t1",
      showCommunityTag: true,
    });

    await act(async () => {
      observerCallback?.([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(fetchMoreBookmarkedThreadsMock).toHaveBeenCalledTimes(2);
    });
    expect(disconnectMock).toHaveBeenCalled();
  });

  it("syncs when initialThreads props change", () => {
    const { rerender } = render(
      <InfiniteSavedFeed
        initialThreads={[makeThread("t1", "First")]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    rerender(
      <InfiniteSavedFeed
        initialThreads={[makeThread("t3", "Updated")]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    expect(screen.getByText("Updated")).toBeInTheDocument();
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("saved-card"));
  });
});
