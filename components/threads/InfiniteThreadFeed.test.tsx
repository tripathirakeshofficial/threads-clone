import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  fetchMoreFeedThreadsMock,
  fetchMoreCommunityThreadsMock,
  threadCardMock,
} = vi.hoisted(() => ({
  fetchMoreFeedThreadsMock: vi.fn(),
  fetchMoreCommunityThreadsMock: vi.fn(),
  threadCardMock: vi.fn(),
}));

vi.mock("@/lib/actions/thread.actions", () => ({
  fetchMoreFeedThreads: fetchMoreFeedThreadsMock,
  fetchMoreCommunityThreads: fetchMoreCommunityThreadsMock,
}));

vi.mock("@/components/threads/ThreadCard", () => ({
  default: threadCardMock,
}));

import InfiniteThreadFeed from "@/components/threads/InfiniteThreadFeed";

type ObserverCallback = (entries: Partial<IntersectionObserverEntry>[]) => void;

let observerCallback: ObserverCallback | null = null;
const observeMock = vi.fn();
const disconnectMock = vi.fn();

class MockIntersectionObserver {
  constructor(cb: ObserverCallback) {
    observerCallback = cb;
  }
  observe = observeMock;
  disconnect = disconnectMock;
  unobserve = vi.fn();
}

const makeThread = (id: string, text: string) =>
  ({
    id,
    publicId: `pub_${id}`,
    text,
    author: { name: "Alice", username: "alice", image: "" },
    createdAt: "2026-12-24T00:00:00.000Z",
    isAuthor: false,
    likeCount: 0,
    isLiked: false,
    replyCount: 0,
    latestReply: null,
  }) as unknown as Parameters<
    typeof InfiniteThreadFeed
  >[0]["initialThreads"][number];

describe("components/threads/InfiniteThreadFeed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observerCallback = null;
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

    threadCardMock.mockImplementation(
      ({ id, text }: { id: string; text: string }) => (
        <article data-testid="thread-card" data-id={id}>
          {text}
        </article>
      ),
    );
  });

  it("renders default and custom empty messages when there are no threads", () => {
    const { rerender } = render(
      <InfiniteThreadFeed
        initialThreads={[]}
        initialNextCursor={null}
        initialHasMore={false}
      />,
    );

    expect(
      screen.getByText("No threads yet. Be the first to post!"),
    ).toBeInTheDocument();

    rerender(
      <InfiniteThreadFeed
        initialThreads={[]}
        initialNextCursor={null}
        initialHasMore={false}
        emptyMessage="No threads in this community yet."
      />,
    );

    expect(
      screen.getByText("No threads in this community yet."),
    ).toBeInTheDocument();
  });

  it("ignores non-intersecting entries, shows loading state, prevents duplicate in-flight fetches, and deduplicates", async () => {
    const cursor1 = { createdAt: "2026-12-24T00:00:00.000Z", id: "t1" };

    let resolveFetch!: (value: unknown) => void;
    fetchMoreFeedThreadsMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(
      <InfiniteThreadFeed
        initialThreads={[makeThread("t1", "First")]}
        initialNextCursor={cursor1}
        initialHasMore={true}
        pageSize={5}
      />,
    );

    expect(observeMock).toHaveBeenCalledTimes(1);

    // Non-intersecting does nothing
    await act(async () => {
      observerCallback?.([{ isIntersecting: false }]);
    });
    expect(fetchMoreFeedThreadsMock).not.toHaveBeenCalled();

    // First intersection starts fetch and shows loading indicator
    act(() => {
      observerCallback?.([{ isIntersecting: true }]);
    });

    expect(screen.getByText("Loading more threads...")).toBeInTheDocument();

    // Second intersection while in-flight is ignored
    act(() => {
      observerCallback?.([{ isIntersecting: true }]);
    });
    expect(fetchMoreFeedThreadsMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFetch({
        success: true,
        threads: [makeThread("t1", "Duplicate"), makeThread("t2", "Second")],
        nextCursor: null,
        hasMore: false,
      });
    });

    await waitFor(() => {
      expect(screen.getAllByTestId("thread-card")).toHaveLength(2);
    });

    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.getByText("Second")).toBeInTheDocument();
  });

  it("loads more community threads when communityId is provided and passes canDelete", async () => {
    const cursor1 = { createdAt: "2026-12-24T00:00:00.000Z", id: "t1" };

    fetchMoreCommunityThreadsMock.mockResolvedValueOnce({
      success: true,
      threads: [makeThread("t2", "Community 2")],
      nextCursor: null,
      hasMore: false,
    });

    render(
      <InfiniteThreadFeed
        initialThreads={[makeThread("t1", "Community 1")]}
        initialNextCursor={cursor1}
        initialHasMore={true}
        pageSize={10}
        communityId="507f1f77bcf86cd799439011"
        canDelete={true}
      />,
    );

    expect(threadCardMock.mock.calls[0][0]).toMatchObject({
      id: "t1",
      canDelete: true,
    });

    await act(async () => {
      observerCallback?.([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(fetchMoreCommunityThreadsMock).toHaveBeenCalledWith(
        "507f1f77bcf86cd799439011",
        cursor1,
        10,
      );
      expect(screen.getByText("Community 2")).toBeInTheDocument();
    });
  });

  it("stops observing when fetchMoreFeedThreads returns success: false", async () => {
    const cursor1 = { createdAt: "2026-12-24T00:00:00.000Z", id: "t1" };

    fetchMoreFeedThreadsMock.mockResolvedValueOnce({
      success: false,
      threads: [],
      nextCursor: null,
      hasMore: false,
    });

    render(
      <InfiniteThreadFeed
        initialThreads={[makeThread("t1", "First")]}
        initialNextCursor={cursor1}
        initialHasMore={true}
      />,
    );

    await act(async () => {
      observerCallback?.([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(fetchMoreFeedThreadsMock).toHaveBeenCalledTimes(1);
      expect(disconnectMock).toHaveBeenCalled();
    });
  });

  it("blurs media threads when hideSensitiveMedia is enabled and toggles reveal/hide", () => {
    const withMedia = {
      ...makeThread("m1", "Photo thread"),
      media: [
        {
          key: "media_1",
          url: "https://example.com/photo.jpg",
          type: "image" as const,
        },
      ],
    };
    const withoutMedia = makeThread("t1", "Text only");

    render(
      <InfiniteThreadFeed
        initialThreads={[withMedia, withoutMedia]}
        initialNextCursor={null}
        initialHasMore={false}
        hideSensitiveMedia={true}
      />,
    );

    const revealButton = screen.getByRole("button", {
      name: /show sensitive media/i,
    });
    expect(revealButton.parentElement).toHaveClass("inset-0");

    fireEvent.click(revealButton);

    const hideButton = screen.getByRole("button", { name: /hide media/i });
    expect(hideButton.parentElement).not.toHaveClass("inset-0");

    fireEvent.click(hideButton);
    expect(
      screen.getByRole("button", { name: /show sensitive media/i }),
    ).toBeInTheDocument();
  });
});
