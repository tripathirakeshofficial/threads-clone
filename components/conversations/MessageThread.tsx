"use client";

import { ArrowLeft, Check, Loader2, Lock, Send, Trash2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { MessageCursor } from "@/database/actions/message.actions";
import {
  deleteConversationAction,
  fetchMoreMessagesAction,
  markConversationReadAction,
  respondToMessageRequestAction,
  sendMessageAction,
  unsendMessageAction,
} from "@/lib/actions/message.actions";
import { formatRelativeTime } from "@/lib/utils";

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  media?: Array<{ url: string; key: string }>;
  isDeleted: boolean;
  createdAt: string;
  pending?: boolean;
}

interface MessageThreadProps {
  conversationId: string;
  currentUserId: string;
  status: "active" | "pending" | "declined";
  isRequestFromOther: boolean;
  otherUser: {
    id: string;
    name: string;
    username: string;
    image: string;
    isPrivate: boolean;
  } | null;
  initialMessages: ChatMessageItem[];
  initialNextCursor: MessageCursor | null;
  initialHasMore: boolean;
}

const MAX_MESSAGE_LENGTH = 2000;

const normalizeMessage = (raw: unknown): ChatMessageItem | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    typeof r.conversationId !== "string" ||
    typeof r.senderId !== "string" ||
    typeof r.text !== "string" ||
    typeof r.createdAt !== "string"
  ) {
    return null;
  }

  const media: Array<{ url: string; key: string }> = Array.isArray(r.media)
    ? r.media
        .filter(
          (m): m is { url: string; key: string } =>
            Boolean(m) &&
            typeof (m as Record<string, unknown>).url === "string" &&
            typeof (m as Record<string, unknown>).key === "string",
        )
        .map((m) => ({ url: m.url, key: m.key }))
    : [];

  return {
    id: r.id,
    conversationId: r.conversationId,
    senderId: r.senderId,
    text: r.text,
    media,
    isDeleted: Boolean(r.isDeleted),
    createdAt: r.createdAt,
    pending: false,
  };
};

const MessageThread = ({
  conversationId,
  currentUserId,
  status: initialStatus,
  isRequestFromOther: initialIsRequestFromOther,
  otherUser,
  initialMessages,
  initialNextCursor,
  initialHasMore,
}: MessageThreadProps) => {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [isRequestFromOther, setIsRequestFromOther] = useState(
    initialIsRequestFromOther,
  );
  const [messages, setMessages] = useState<ChatMessageItem[]>(initialMessages);
  const [nextCursor, setNextCursor] = useState<MessageCursor | null>(
    initialNextCursor,
  );
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [draft, setDraft] = useState("");
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeletingConversation, setIsDeletingConversation] = useState(false);
  const [isRequestPending, startRequestTransition] = useTransition();
  const [isSending, startSendTransition] = useTransition();

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prependScrollSnapshotRef = useRef<{
    scrollHeight: number;
    scrollTop: number;
  } | null>(null);
  const shouldScrollToBottomRef = useRef(true);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, []);

  useEffect(() => {
    setStatus(initialStatus);
    setIsRequestFromOther(initialIsRequestFromOther);
    setMessages(initialMessages);
    setNextCursor(initialNextCursor);
    setHasMore(initialHasMore);
    setDraft("");
    setConfirmDelete(false);
    shouldScrollToBottomRef.current = true;
  }, [
    conversationId,
    initialStatus,
    initialIsRequestFromOther,
    initialMessages,
    initialNextCursor,
    initialHasMore,
  ]);

  useEffect(() => {
    resizeTextarea();
  }, [draft, resizeTextarea]);

  useEffect(() => {
    void markConversationReadAction(conversationId);
  }, [conversationId]);

  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (prependScrollSnapshotRef.current) {
      const { scrollHeight: prevHeight, scrollTop: prevTop } =
        prependScrollSnapshotRef.current;
      prependScrollSnapshotRef.current = null;
      container.scrollTop = container.scrollHeight - prevHeight + prevTop;
      return;
    }

    if (shouldScrollToBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "auto" });
      shouldScrollToBottomRef.current = false;
    }
  }, [messages]);

  const handleLoadOlder = useCallback(async () => {
    if (!hasMore || !nextCursor || isLoadingOlder) return;
    const container = scrollContainerRef.current;
    if (container) {
      prependScrollSnapshotRef.current = {
        scrollHeight: container.scrollHeight,
        scrollTop: container.scrollTop,
      };
    }

    setIsLoadingOlder(true);
    try {
      const result = await fetchMoreMessagesAction(
        conversationId,
        nextCursor,
        20,
      );
      if (!result.success) {
        prependScrollSnapshotRef.current = null;
        setHasMore(false);
        return;
      }

      const normalizedOlder = result.messages
        .map(normalizeMessage)
        .filter((m): m is ChatMessageItem => m !== null);

      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = normalizedOlder.filter(
          (m) => !existingIds.has(m.id),
        );
        return [...uniqueOlder, ...prev];
      });
      setNextCursor(result.nextCursor);
      setHasMore(result.hasMore);
    } finally {
      setIsLoadingOlder(false);
    }
  }, [conversationId, hasMore, isLoadingOlder, nextCursor]);

  useEffect(() => {
    const root = scrollContainerRef.current;
    const target = topSentinelRef.current;
    if (!root || !target || !hasMore || isLoadingOlder) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void handleLoadOlder();
        }
      },
      { root, rootMargin: "120px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [handleLoadOlder, hasMore, isLoadingOlder, messages.length]);

  const handleRequestDecision = (decision: "accept" | "decline") => {
    startRequestTransition(async () => {
      const result = await respondToMessageRequestAction(
        conversationId,
        decision,
      );
      if (!result.success) {
        toast.error(result.message || "Unable to update message request.");
        return;
      }

      if (decision === "accept") {
        setStatus("active");
        setIsRequestFromOther(false);
        toast.success("Message request accepted.");
      } else {
        setStatus("declined");
        setIsRequestFromOther(false);
        toast.success("Message request declined.");
      }
      router.refresh();
    });
  };

  const handleDeleteConversation = async () => {
    if (isDeletingConversation) return;
    setIsDeletingConversation(true);
    const result = await deleteConversationAction(conversationId);
    setIsDeletingConversation(false);

    if (!result.success) {
      toast.error(result.message || "Unable to delete conversation.");
      return;
    }

    toast.success("Conversation deleted.");
    router.push("/conversations");
    router.refresh();
  };

  const submitDraft = useCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed || status === "declined") return;

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: ChatMessageItem = {
      id: tempId,
      conversationId,
      senderId: currentUserId,
      text: trimmed,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      pending: true,
    };

    shouldScrollToBottomRef.current = true;
    setMessages((prev) => [...prev, optimisticMsg]);
    setDraft("");

    startSendTransition(async () => {
      const result: unknown = await sendMessageAction(conversationId, trimmed);
      const resObj =
        result && typeof result === "object"
          ? (result as Record<string, unknown>)
          : null;
      const confirmed = normalizeMessage(resObj?.message);

      if (!resObj?.success || !confirmed) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setDraft(trimmed);
        const errMsg =
          typeof resObj?.message === "string"
            ? resObj.message
            : "Failed to send message.";
        toast.error(errMsg);
        return;
      }

      setMessages((prev) => prev.map((m) => (m.id === tempId ? confirmed : m)));
    });
  }, [conversationId, currentUserId, draft, status]);

  const handleSend = (event: FormEvent) => {
    event.preventDefault();
    submitDraft();
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!isSending && draft.trim().length > 0) {
        submitDraft();
      }
    }
  };

  const handleUnsend = async (messageId: string) => {
    const previous = messages;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, text: "", media: [], isDeleted: true } : m,
      ),
    );

    const result = await unsendMessageAction(messageId, conversationId);
    if (!result.success) {
      setMessages(previous);
      toast.error(result.message || "Unable to unsend message.");
    }
  };

  const avatar = otherUser?.image || "/assets/profile.svg";
  const remainingChars = MAX_MESSAGE_LENGTH - draft.length;
  const showCharCount = draft.length >= MAX_MESSAGE_LENGTH - 200;

  return (
    <div className="flex h-full min-w-0 flex-col bg-dark-1">
      <header className="flex items-center justify-between gap-2 border-b border-dark-4 bg-dark-2 px-3 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/conversations"
            aria-label="Back to conversations"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-light-2 transition-colors hover:bg-dark-3 xl:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>

          <Link
            href={otherUser ? `/@${otherUser.username}` : "/conversations"}
            className="flex min-w-0 items-center gap-2.5"
          >
            <Image
              src={avatar}
              alt={otherUser ? `${otherUser.name}'s avatar` : "User avatar"}
              width={38}
              height={38}
              className="size-9 shrink-0 rounded-full object-cover"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <p className="truncate text-small-semibold text-light-1">
                  {otherUser?.name ?? "Conversation"}
                </p>
                {otherUser?.isPrivate && (
                  <Lock
                    className="size-3 shrink-0 text-light-3"
                    aria-label="Private account"
                  />
                )}
              </div>
              {otherUser && (
                <p className="truncate text-subtle-medium text-gray-500">
                  @{otherUser.username}
                </p>
              )}
            </div>
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {otherUser && (
            <Link
              href={`/@${otherUser.username}`}
              className="shrink-0 rounded-lg border border-dark-4 bg-dark-3 px-2.5 py-1.5 text-subtle-medium text-light-2 transition-colors hover:bg-dark-4 hover:text-light-1"
            >
              Profile
            </Link>
          )}

          {confirmDelete ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={isDeletingConversation}
                onClick={() => void handleDeleteConversation()}
                className="rounded-lg bg-red-500/90 px-2.5 py-1.5 text-subtle-medium font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {isDeletingConversation ? "Deleting..." : "Confirm"}
              </button>
              <button
                type="button"
                disabled={isDeletingConversation}
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-dark-4 bg-dark-3 px-2.5 py-1.5 text-subtle-medium text-light-2 hover:bg-dark-4 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isDeletingConversation}
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete conversation"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dark-4 bg-dark-3 px-2.5 py-1.5 text-subtle-medium text-light-2 transition-colors hover:border-red-500/50 hover:text-red-400 disabled:opacity-50"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
        </div>
      </header>

      {status === "pending" && isRequestFromOther && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dark-4 bg-dark-2/90 px-4 py-3">
          <p className="text-small-regular text-light-2">
            <span className="font-semibold text-light-1">
              {otherUser?.name ?? "This user"}
            </span>{" "}
            sent you a message request.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isRequestPending}
              onClick={() => handleRequestDecision("accept")}
              className="bg-primary-500 text-white hover:bg-primary-500/90"
            >
              <Check className="mr-1 size-4" aria-hidden="true" />
              Accept
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRequestPending}
              onClick={() => handleRequestDecision("decline")}
              className="border-dark-4 bg-dark-3 text-light-2 hover:bg-dark-4"
            >
              <X className="mr-1 size-4" aria-hidden="true" />
              Decline
            </Button>
          </div>
        </div>
      )}

      {status === "pending" && !isRequestFromOther && (
        <div className="border-b border-dark-4 bg-dark-2/60 px-4 py-2 text-center text-subtle-medium text-light-3">
          Message request pending — they will see your messages once accepted.
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className="custom-scrollbar flex flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-4 sm:px-4"
      >
        {hasMore && (
          <div ref={topSentinelRef} className="flex justify-center pb-2">
            <button
              type="button"
              disabled={isLoadingOlder}
              onClick={() => void handleLoadOlder()}
              className="rounded-lg border border-dark-4 bg-dark-2 px-3 py-1.5 text-subtle-medium text-light-2 transition-colors hover:bg-dark-3 disabled:opacity-50"
            >
              {isLoadingOlder ? "Loading..." : "Load older messages"}
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="my-auto text-center text-small-regular text-gray-500">
            Start the conversation below.
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === currentUserId;
            return (
              <div
                key={msg.id}
                className={`group flex min-w-0 items-end gap-2 ${
                  isMine ? "justify-end" : "justify-start"
                }`}
              >
                {isMine && !msg.isDeleted && !msg.pending && (
                  <button
                    type="button"
                    onClick={() => void handleUnsend(msg.id)}
                    aria-label="Unsend message"
                    className="mb-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-gray-500 opacity-70 transition-opacity hover:bg-dark-3 hover:text-red-400 group-hover:opacity-100 sm:opacity-0"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                )}

                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-small-regular sm:max-w-[75%] ${
                    msg.isDeleted
                      ? "border border-dark-4 bg-dark-2/50 italic text-gray-500"
                      : isMine
                        ? "bg-primary-500 text-white"
                        : "border border-dark-4 bg-dark-2 text-light-1"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">
                    {msg.isDeleted ? "This message was unsent" : msg.text}
                  </p>
                  <div
                    className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${
                      isMine ? "text-white/75" : "text-gray-500"
                    }`}
                  >
                    {msg.pending && (
                      <Loader2
                        className="size-3 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    <span suppressHydrationWarning>
                      {formatRelativeTime(msg.createdAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}

        <div ref={bottomRef} />
      </div>

      {status === "declined" ? (
        <div className="border-t border-dark-4 bg-dark-2 px-4 py-3 text-center text-small-regular text-gray-500">
          This message request was declined.
        </div>
      ) : (
        <form
          onSubmit={handleSend}
          className="flex flex-col gap-1.5 border-t border-dark-4 bg-dark-2 px-3 py-3 sm:px-4"
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder="Write a message..."
              maxLength={MAX_MESSAGE_LENGTH}
              className="max-h-36 min-h-[42px] flex-1 resize-none rounded-xl border border-dark-4 bg-dark-1 px-3.5 py-2.5 text-small-regular leading-5 text-light-1 placeholder:text-gray-500 focus:border-primary-500 focus:outline-none"
            />
            <Button
              type="submit"
              disabled={isSending || draft.trim().length === 0}
              className="h-[42px] shrink-0 bg-primary-500 text-white hover:bg-primary-500/90 disabled:opacity-50"
            >
              {isSending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
              <span className="sr-only">Send</span>
            </Button>
          </div>

          {showCharCount && (
            <div className="flex justify-end px-1">
              <span
                className={`text-[11px] tabular-nums ${
                  remainingChars <= 25 ? "text-red-400" : "text-gray-500"
                }`}
              >
                {remainingChars} characters left
              </span>
            </div>
          )}
        </form>
      )}
    </div>
  );
};

export default MessageThread;
