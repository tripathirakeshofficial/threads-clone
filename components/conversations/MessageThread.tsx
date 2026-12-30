"use client";

import {
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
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
import { useLiveSync } from "@/hooks/useLiveSync";
import {
  deleteConversationAction,
  fetchMoreMessagesAction,
  markConversationReadAction,
  respondToMessageRequestAction,
  sendMessageAction,
  unsendMessageAction,
  updateGroupTitleAction,
} from "@/lib/actions/message.actions";
import {
  fetchRealtimeSync,
  type RealtimeSyncResponse,
} from "@/lib/realtime/syncClient";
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
  deliveredTo?: string[];
  readBy?: string[];
  deletedFor?: string[];
}

export interface GroupParticipantSummary {
  id: string;
  name: string;
  username: string;
  image: string;
  isPrivate: boolean;
}

export type MessageActionResult = {
  success: boolean;
  message?: string;
  conversationDeleted?: boolean;
};

export type AddGroupParticipantsResult = MessageActionResult & {
  addedPublicIds?: string[];
  pendingPrivateIds?: string[];
};

interface MessageThreadProps {
  conversationId: string;
  currentUserId: string;
  status: "active" | "pending" | "declined";
  isRequestFromOther: boolean;
  otherUser: GroupParticipantSummary | null;
  initialMessages: ChatMessageItem[];
  initialNextCursor: MessageCursor | null;
  initialHasMore: boolean;
  isGroup?: boolean;
  groupTitle?: string | null;
  participants?: GroupParticipantSummary[];
  pendingParticipants?: GroupParticipantSummary[];
  isPendingGroupInvite?: boolean;
  onDeleteMessageForMe?: (
    messageId: string,
    conversationId: string,
  ) => Promise<MessageActionResult>;
  onAddGroupParticipants?: (
    conversationId: string,
    userIds: string[],
    groupTitle?: string | null,
  ) => Promise<AddGroupParticipantsResult>;
  onRespondToGroupInvite?: (
    conversationId: string,
    decision: "approve" | "decline",
  ) => Promise<MessageActionResult>;
  onLeaveConversation?: (
    conversationId: string,
  ) => Promise<MessageActionResult>;
}

const MAX_MESSAGE_LENGTH = 2000;
const EMPTY_PARTICIPANTS: GroupParticipantSummary[] = [];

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

  const toStringArray = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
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
    deliveredTo: toStringArray(r.deliveredTo),
    readBy: toStringArray(r.readBy),
    deletedFor: toStringArray(r.deletedFor),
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
  isGroup: initialIsGroup = false,
  groupTitle = null,
  participants = EMPTY_PARTICIPANTS,
  pendingParticipants = EMPTY_PARTICIPANTS,
  isPendingGroupInvite = false,
  onDeleteMessageForMe,
  onAddGroupParticipants,
  onRespondToGroupInvite,
  onLeaveConversation,
}: MessageThreadProps) => {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [isRequestFromOther, setIsRequestFromOther] = useState(
    initialIsRequestFromOther,
  );
  const [isGroup, setIsGroup] = useState(initialIsGroup);
  const [currentTitle, setCurrentTitle] = useState<string | null>(groupTitle);
  const [titleDraft, setTitleDraft] = useState(groupTitle ?? "");
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [pendingInvite, setPendingInvite] = useState(isPendingGroupInvite);
  const [messages, setMessages] = useState<ChatMessageItem[]>(initialMessages);
  const [nextCursor, setNextCursor] = useState<MessageCursor | null>(
    initialNextCursor,
  );
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [draft, setDraft] = useState("");
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [isDeletingConversation, setIsDeletingConversation] = useState(false);
  const [isLeavingGroup, setIsLeavingGroup] = useState(false);
  const [openMenuMessageId, setOpenMenuMessageId] = useState<string | null>(
    null,
  );
  const [menuAnchor, setMenuAnchor] = useState<{
    top: number;
    left: number;
    bottom: number;
  } | null>(null);
  const [openReceiptMessageId, setOpenReceiptMessageId] = useState<
    string | null
  >(null);
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [followingCandidates, setFollowingCandidates] = useState<
    GroupParticipantSummary[]
  >([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [isLoadingFollowing, setIsLoadingFollowing] = useState(false);
  const [isAddingMembers, setIsAddingMembers] = useState(false);
  const [isRequestPending, startRequestTransition] = useTransition();
  const [isSending, startSendTransition] = useTransition();

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const membersPopoverRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const activeMenuRef = useRef<HTMLDivElement | null>(null);
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const prependScrollSnapshotRef = useRef<{
    scrollHeight: number;
    scrollTop: number;
  } | null>(null);
  const shouldScrollToBottomRef = useRef(true);
  const lastSeenMessageIdRef = useRef<string | null>(
    initialMessages.length > 0
      ? initialMessages[initialMessages.length - 1].id
      : null,
  );
  const isSyncingThreadRef = useRef(false);

  const closeOverlays = useCallback(() => {
    setOpenMenuMessageId(null);
    setMenuAnchor(null);
    setOpenReceiptMessageId(null);
    activeTriggerRef.current = null;
  }, []);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, []);

  useEffect(() => {
    setStatus(initialStatus);
    setIsRequestFromOther(initialIsRequestFromOther);
    setIsGroup(initialIsGroup);
    setCurrentTitle(groupTitle);
    setTitleDraft(groupTitle ?? "");
    setIsEditingTitle(false);
    setPendingInvite(isPendingGroupInvite);
    setMessages(initialMessages);
    setNextCursor(initialNextCursor);
    setHasMore(initialHasMore);
    setDraft("");
    setConfirmDelete(false);
    setConfirmLeave(false);
    closeOverlays();
    setIsMembersOpen(false);
    shouldScrollToBottomRef.current = true;
    lastSeenMessageIdRef.current =
      initialMessages.length > 0
        ? initialMessages[initialMessages.length - 1].id
        : null;
  }, [
    conversationId,
    initialStatus,
    initialIsRequestFromOther,
    initialIsGroup,
    groupTitle,
    isPendingGroupInvite,
    initialMessages,
    initialNextCursor,
    initialHasMore,
    closeOverlays,
  ]);

  useEffect(() => {
    if (isEditingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    if (!isMembersOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        membersPopoverRef.current &&
        !membersPopoverRef.current.contains(event.target as Node)
      ) {
        setIsMembersOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isMembersOpen]);

  useEffect(() => {
    if (!openMenuMessageId && !openReceiptMessageId) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inMenu = activeMenuRef.current?.contains(target) ?? false;
      const inTrigger = activeTriggerRef.current?.contains(target) ?? false;
      if (!inMenu && !inTrigger) {
        closeOverlays();
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        closeOverlays();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuMessageId, openReceiptMessageId, closeOverlays]);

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

  const syncThreadMessages = useCallback(async () => {
    if (isSyncingThreadRef.current || isSending || isDeletingConversation) {
      return;
    }
    isSyncingThreadRef.current = true;
    try {
      router.refresh();
    } finally {
      isSyncingThreadRef.current = false;
    }
  }, [isDeletingConversation, isSending, router]);

  const threadFetcher = useCallback(
    (signal: AbortSignal) => fetchRealtimeSync(signal, conversationId),
    [conversationId],
  );

  const handleThreadSnapshot = useCallback(
    (snapshot: RealtimeSyncResponse) => {
      const remoteLastId = snapshot.threadMeta?.lastMessageId ?? null;
      if (!remoteLastId) return;

      if (lastSeenMessageIdRef.current !== remoteLastId) {
        lastSeenMessageIdRef.current = remoteLastId;
        void syncThreadMessages();
      }
    },
    [syncThreadMessages],
  );

  useLiveSync({
    fetcher: threadFetcher,
    enabled: status !== "declined",
    intervalMs: 6000,
    onSnapshot: handleThreadSnapshot,
  });

  useEffect(() => {
    if (!isAddMemberOpen) return;

    let cancelled = false;
    setIsLoadingFollowing(true);

    void (async () => {
      try {
        const res = await fetch("/api/users/following", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          users?: Array<{
            _id?: string;
            id?: string;
            name?: string;
            username?: string;
            image?: string;
            isPrivate?: boolean;
          }>;
        };

        const existingIds = new Set([
          currentUserId,
          ...participants.map((p) => p.id),
          ...pendingParticipants.map((p) => p.id),
        ]);

        const mapped: GroupParticipantSummary[] = (data.users ?? [])
          .map((u) => ({
            id: String(u.id ?? u._id ?? ""),
            name: u.name ?? "User",
            username: u.username ?? "user",
            image: u.image || "/assets/profile.svg",
            isPrivate: Boolean(u.isPrivate),
          }))
          .filter((u) => u.id && !existingIds.has(u.id));

        if (!cancelled) {
          setFollowingCandidates(mapped);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingFollowing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUserId, isAddMemberOpen, participants, pendingParticipants]);

  const filteredMemberResults = followingCandidates.filter((u) => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
    );
  });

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

  const handleGroupInviteDecision = (decision: "approve" | "decline") => {
    startRequestTransition(async () => {
      if (!onRespondToGroupInvite) {
        toast.error("Group invite approval is not wired on this page yet.");
        return;
      }

      const result = await onRespondToGroupInvite(conversationId, decision);
      if (!result.success) {
        toast.error(result.message || "Unable to respond to group invite.");
        return;
      }

      setPendingInvite(false);
      toast.success(
        decision === "approve"
          ? "Joined the group chat."
          : "Declined the group invite.",
      );
      router.refresh();
    });
  };

  const handleSaveTitle = async () => {
    if (isSavingTitle) return;
    setIsSavingTitle(true);
    try {
      const result = await updateGroupTitleAction(conversationId, titleDraft);
      if (!result.success) {
        toast.error(result.message || "Unable to save group title.");
        return;
      }
      setIsGroup(true);
      setCurrentTitle(result.title ?? null);
      setTitleDraft(result.title ?? "");
      setIsEditingTitle(false);
      toast.success("Group chat title updated.");
      router.refresh();
    } finally {
      setIsSavingTitle(false);
    }
  };

  const handleCancelTitleEdit = () => {
    setTitleDraft(currentTitle ?? "");
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void handleSaveTitle();
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleCancelTitleEdit();
    }
  };

  const handleAddMembers = async () => {
    if (selectedMemberIds.length === 0 || isAddingMembers) return;
    if (!onAddGroupParticipants) {
      toast.error("Group member invites are not wired on this page yet.");
      return;
    }

    setIsAddingMembers(true);
    try {
      const result = await onAddGroupParticipants(
        conversationId,
        selectedMemberIds,
        titleDraft.trim() || currentTitle,
      );
      if (!result.success) {
        toast.error(result.message || "Unable to add participants.");
        return;
      }

      setIsGroup(true);
      if (titleDraft.trim()) {
        setCurrentTitle(titleDraft.trim());
      }

      const pendingCount = result.pendingPrivateIds?.length ?? 0;
      if (pendingCount > 0) {
        toast.success(
          `Group updated. ${pendingCount} private account(s) sent for approval.`,
        );
      } else {
        toast.success("Participants added to the group chat.");
      }

      setSelectedMemberIds([]);
      setMemberQuery("");
      setIsAddMemberOpen(false);
      router.refresh();
    } finally {
      setIsAddingMembers(false);
    }
  };

  const handleLeaveConversation = async () => {
    if (isLeavingGroup || !isGroup) return;
    setIsLeavingGroup(true);

    try {
      if (onLeaveConversation) {
        const result = await onLeaveConversation(conversationId);
        if (!result.success) {
          toast.error(result.message || "Unable to leave conversation.");
          return;
        }
      } else {
        const fallback = await deleteConversationAction(conversationId);
        if (!fallback.success) {
          toast.error(fallback.message || "Unable to leave conversation.");
          return;
        }
      }

      toast.success("You left the group chat.");
      router.push("/conversations");
      router.refresh();
    } finally {
      setIsLeavingGroup(false);
    }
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
      deliveredTo: [],
      readBy: [],
      deletedFor: [],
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

      lastSeenMessageIdRef.current = confirmed.id;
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

  const handleDeleteForMe = async (messageId: string) => {
    const previous = messages;
    closeOverlays();

    const updatedMessages = messages.map((m) =>
      m.id === messageId
        ? { ...m, deletedFor: [...(m.deletedFor ?? []), currentUserId] }
        : m,
    );
    const remainingVisible = updatedMessages.filter(
      (m) => !(m.deletedFor ?? []).includes(currentUserId),
    );

    setMessages(updatedMessages);

    if (!onDeleteMessageForMe) {
      toast.info("Hidden locally; pass onDeleteMessageForMe to persist.");
      return;
    }

    const result = await onDeleteMessageForMe(messageId, conversationId);
    if (!result.success) {
      setMessages(previous);
      toast.error(result.message || "Unable to delete message for you.");
      return;
    }

    if (result.conversationDeleted || remainingVisible.length === 0) {
      toast.success("All messages deleted — conversation removed.");
      router.push("/conversations");
      router.refresh();
    }
  };

  const handleDeleteForEveryone = async (messageId: string) => {
    const previous = messages;
    closeOverlays();

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, text: "", media: [], isDeleted: true } : m,
      ),
    );

    const result = await unsendMessageAction(messageId, conversationId);
    if (!result.success) {
      setMessages(previous);
      toast.error(result.message || "Unable to delete message for everyone.");
    }
  };

  const participantNameMap = new Map(
    participants.map((p) => [p.id, p.name || p.username]),
  );
  if (otherUser) {
    participantNameMap.set(otherUser.id, otherUser.name || otherUser.username);
  }

  const getReceiptState = (msg: ChatMessageItem) => {
    if (msg.pending) {
      return {
        state: "sending" as const,
        label: "Sending",
        readNames: [] as string[],
        deliveredOnlyNames: [] as string[],
      };
    }

    const recipientIds = isGroup
      ? participants.map((p) => p.id).filter((id) => id !== currentUserId)
      : otherUser
        ? [otherUser.id]
        : [];

    const readIds = Array.from(
      new Set((msg.readBy ?? []).filter((id) => id !== currentUserId)),
    );
    const deliveredIds = Array.from(
      new Set(
        [...(msg.deliveredTo ?? []), ...(msg.readBy ?? [])].filter(
          (id) => id !== currentUserId,
        ),
      ),
    );

    const readSet = new Set(readIds);
    const deliveredOnlyIds = deliveredIds.filter((id) => !readSet.has(id));

    const isRead = isGroup
      ? recipientIds.length > 0 && recipientIds.every((id) => readSet.has(id))
      : recipientIds.length > 0
        ? recipientIds.some((id) => readSet.has(id))
        : readIds.length > 0;

    if (isRead) {
      return {
        state: "read" as const,
        label:
          isGroup && recipientIds.length > 1
            ? `Read by ${readIds.length}/${recipientIds.length}`
            : "Read",
        readNames: readIds.map((id) => participantNameMap.get(id) ?? "Member"),
        deliveredOnlyNames: deliveredOnlyIds.map(
          (id) => participantNameMap.get(id) ?? "Member",
        ),
      };
    }

    const isDelivered =
      recipientIds.length > 0
        ? recipientIds.some((id) => deliveredIds.includes(id))
        : deliveredIds.length > 0;

    if (isDelivered) {
      return {
        state: "delivered" as const,
        label:
          isGroup && recipientIds.length > 1
            ? readIds.length > 0
              ? `Read by ${readIds.length}/${recipientIds.length}`
              : `Delivered to ${deliveredIds.length}/${recipientIds.length}`
            : "Delivered",
        readNames: readIds.map((id) => participantNameMap.get(id) ?? "Member"),
        deliveredOnlyNames: deliveredOnlyIds.map(
          (id) => participantNameMap.get(id) ?? "Member",
        ),
      };
    }

    return {
      state: "sent" as const,
      label: "Sent",
      readNames: [] as string[],
      deliveredOnlyNames: [] as string[],
    };
  };

  const renderReceiptIcon = (msg: ChatMessageItem) => {
    const receipt = getReceiptState(msg);

    if (receipt.state === "sending") {
      return (
        <Loader2 className="size-3 animate-spin" aria-label="Sending message" />
      );
    }

    const icon =
      receipt.state === "read" ? (
        <CheckCheck
          className="size-3 text-rose-600 dark:text-rose-400"
          aria-label="Read"
        />
      ) : receipt.state === "delivered" ? (
        <CheckCheck className="size-3 text-white/75" aria-label="Delivered" />
      ) : (
        <Check className="size-3 text-white/75" aria-label="Sent" />
      );

    return (
      <span className="relative inline-flex items-center">
        <button
          type="button"
          onClick={() => {
            setOpenMenuMessageId(null);
            setMenuAnchor(null);
            setOpenReceiptMessageId((prev) =>
              prev === msg.id ? null : msg.id,
            );
          }}
          title={receipt.label}
          aria-label={receipt.label}
          className="inline-flex items-center rounded p-0.5 hover:bg-white/10"
        >
          {icon}
        </button>

        {openReceiptMessageId === msg.id && (
          <div className="fixed bottom-20 right-4 z-40 w-52 rounded-xl border border-dark-4 bg-dark-2 p-2.5 text-left text-[11px] text-light-2 shadow-2xl sm:absolute sm:bottom-6 sm:right-0">
            <p className="font-semibold text-light-1">{receipt.label}</p>
            {receipt.readNames.length > 0 && (
              <p className="mt-1 text-red-600 dark:text-red-300">
                Read: {receipt.readNames.join(", ")}
              </p>
            )}
            {receipt.deliveredOnlyNames.length > 0 && (
              <p className="mt-0.5 text-light-3">
                Delivered: {receipt.deliveredOnlyNames.join(", ")}
              </p>
            )}
          </div>
        )}
      </span>
    );
  };

  const visibleMessages = messages.filter(
    (msg) => !(msg.deletedFor ?? []).includes(currentUserId),
  );

  const memberCount = participants.length > 0 ? participants.length : 2;
  const headerTitle = isGroup
    ? currentTitle?.trim() || "Group chat"
    : (otherUser?.name ?? "Conversation");

  const avatar = otherUser?.image || "/assets/profile.svg";
  const remainingChars = MAX_MESSAGE_LENGTH - draft.length;
  const showCharCount = draft.length >= MAX_MESSAGE_LENGTH - 200;

  const activeMenuMsg = openMenuMessageId
    ? visibleMessages.find((m) => m.id === openMenuMessageId)
    : null;

  const menuPosition = (() => {
    if (!activeMenuMsg || !menuAnchor) return null;

    const isMine = activeMenuMsg.senderId === currentUserId;
    const menuWidth = 188;
    const menuHeight = isMine && !activeMenuMsg.isDeleted ? 84 : 44;
    const padding = 12;

    const threadRect =
      scrollContainerRef.current?.getBoundingClientRect() ?? null;
    const minLeft = threadRect ? threadRect.left + padding : padding;
    const maxLeft = threadRect
      ? threadRect.right - menuWidth - padding
      : window.innerWidth - menuWidth - padding;

    const desiredLeft = isMine
      ? menuAnchor.left - menuWidth + 28
      : menuAnchor.left;
    const clampedLeft = Math.max(
      minLeft,
      Math.min(desiredLeft, Math.max(minLeft, maxLeft)),
    );

    const openAbove = menuAnchor.top - menuHeight - 8 >= padding;
    const clampedTop = openAbove
      ? menuAnchor.top - menuHeight - 8
      : Math.min(
          menuAnchor.bottom + 8,
          window.innerHeight - menuHeight - padding,
        );

    return { top: clampedTop, left: clampedLeft, isMine };
  })();

  return (
    <div className="flex h-full min-w-0 flex-col bg-dark-1">
      <header className="relative flex items-center justify-between gap-2 border-b border-dark-4 bg-dark-2 px-3 py-3 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link
            href="/conversations"
            aria-label="Back to conversations"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-light-2 transition-colors hover:bg-dark-3 xl:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>

          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {!isGroup && otherUser ? (
              <Link
                href={`/@${otherUser.username}`}
                className="flex min-w-0 items-center gap-2.5"
              >
                <div className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-dark-3">
                  <Image
                    src={avatar}
                    alt={`${otherUser.name}'s avatar`}
                    width={38}
                    height={38}
                    className="size-9 rounded-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-small-semibold text-light-1">
                      {headerTitle}
                    </p>
                    {otherUser.isPrivate && (
                      <Lock
                        className="size-3 shrink-0 text-light-3"
                        aria-label="Private account"
                      />
                    )}
                  </div>
                  <p className="truncate text-subtle-medium text-gray-500">
                    @{otherUser.username}
                  </p>
                </div>
              </Link>
            ) : (
              <div
                ref={membersPopoverRef}
                className="relative flex min-w-0 flex-1 items-center gap-2.5"
              >
                <div className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-dark-3">
                  <Users className="size-4 text-light-1" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  {isEditingTitle ? (
                    <div className="flex min-w-0 items-center gap-1">
                      <input
                        ref={titleInputRef}
                        type="text"
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onKeyDown={handleTitleKeyDown}
                        maxLength={100}
                        placeholder="Group chat title..."
                        aria-label="Edit group chat title"
                        disabled={isSavingTitle}
                        className="h-7 min-w-0 max-w-[180px] flex-1 rounded-md border border-primary-500 bg-dark-1 px-2 text-small-semibold text-light-1 placeholder:text-gray-500 focus:outline-none disabled:opacity-60"
                      />
                      <button
                        type="button"
                        disabled={isSavingTitle}
                        onClick={() => void handleSaveTitle()}
                        aria-label="Save group title"
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-500 text-white hover:bg-primary-500/90 disabled:opacity-50"
                      >
                        {isSavingTitle ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Check className="size-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isSavingTitle}
                        onClick={handleCancelTitleEdit}
                        aria-label="Cancel editing title"
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-dark-4 bg-dark-3 text-light-2 hover:bg-dark-4 disabled:opacity-50"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex min-w-0 items-center gap-1.5">
                      <p className="truncate text-small-semibold text-light-1">
                        {headerTitle}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTitleDraft(currentTitle ?? "");
                          setIsEditingTitle(true);
                        }}
                        aria-label="Rename group chat"
                        title="Rename group chat"
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded text-gray-500 transition-colors hover:bg-dark-3 hover:text-light-1"
                      >
                        <Pencil className="size-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsMembersOpen((prev) => !prev)}
                    aria-expanded={isMembersOpen}
                    className="inline-flex items-center gap-1 text-subtle-medium text-light-3 underline-offset-2 tabular-nums hover:text-light-1 hover:underline"
                  >
                    <span>{memberCount} members</span>
                    {pendingParticipants.length > 0 && (
                      <span className="text-amber-300">
                        · {pendingParticipants.length} pending
                      </span>
                    )}
                  </button>
                </div>

                {isMembersOpen && (
                  <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-xl border border-dark-4 bg-dark-2 p-2.5 shadow-xl">
                    <div className="flex items-center justify-between px-1.5 pb-1.5">
                      <span className="text-subtle-semibold text-light-1">
                        Members ({participants.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsMembersOpen(false)}
                        aria-label="Close members list"
                        className="rounded-md p-0.5 text-light-3 hover:bg-dark-3 hover:text-light-1"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>

                    <div className="max-h-56 space-y-1 overflow-y-auto">
                      {participants.map((member) => (
                        <Link
                          key={member.id}
                          href={`/@${member.username}`}
                          onClick={() => setIsMembersOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-dark-3"
                        >
                          <Image
                            src={member.image || "/assets/profile.svg"}
                            alt={member.name}
                            width={28}
                            height={28}
                            className="size-7 shrink-0 rounded-full object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-small-semibold leading-tight text-light-1">
                              {member.name}
                              {member.id === currentUserId ? " (You)" : ""}
                            </p>
                            <p className="truncate text-subtle-medium leading-tight text-gray-500">
                              @{member.username}
                            </p>
                          </div>
                        </Link>
                      ))}

                      {pendingParticipants.length > 0 && (
                        <div className="mt-2 border-t border-dark-4 pt-2">
                          <p className="px-2 pb-1 text-[11px] font-medium text-amber-300">
                            Pending approval ({pendingParticipants.length})
                          </p>
                          {pendingParticipants.map((member) => (
                            <div
                              key={member.id}
                              className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 opacity-80"
                            >
                              <Image
                                src={member.image || "/assets/profile.svg"}
                                alt={member.name}
                                width={28}
                                height={28}
                                className="size-7 shrink-0 rounded-full object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-small-regular leading-tight text-light-2">
                                  {member.name}
                                </p>
                                <p className="truncate text-subtle-medium leading-tight text-gray-500">
                                  @{member.username}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setIsAddMemberOpen((prev) => !prev)}
            aria-label="Add participants"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dark-4 bg-dark-3 px-2.5 py-1.5 text-subtle-medium text-light-2 transition-colors hover:bg-dark-4 hover:text-light-1"
          >
            <UserPlus className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Add</span>
          </button>

          {isGroup &&
            (confirmLeave ? (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={isLeavingGroup}
                  onClick={() => void handleLeaveConversation()}
                  className="rounded-lg bg-amber-500/90 px-2.5 py-1.5 text-subtle-medium font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  {isLeavingGroup ? "Leaving..." : "Leave"}
                </button>
                <button
                  type="button"
                  disabled={isLeavingGroup}
                  onClick={() => setConfirmLeave(false)}
                  className="rounded-lg border border-dark-4 bg-dark-3 px-2.5 py-1.5 text-subtle-medium text-light-2 hover:bg-dark-4 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isLeavingGroup}
                onClick={() => setConfirmLeave(true)}
                aria-label="Leave conversation"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dark-4 bg-dark-3 px-2.5 py-1.5 text-subtle-medium text-light-2 transition-colors hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Leave</span>
              </button>
            ))}

          {confirmDelete ? (
            <div className="flex shrink-0 items-center gap-1">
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

      {isAddMemberOpen && (
        <div className="border-b border-dark-4 bg-dark-2/95 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-small-semibold text-light-1">
              Group chat &amp; members (public auto-joins, private needs
              approval)
            </p>
            <button
              type="button"
              onClick={() => setIsAddMemberOpen(false)}
              className="rounded-md p-1 text-light-3 hover:bg-dark-3 hover:text-light-1"
              aria-label="Close add members panel"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              maxLength={100}
              placeholder="Group chat title (optional)..."
              className="flex-1 rounded-lg border border-dark-4 bg-dark-1 px-3 py-2 text-small-regular text-light-1 placeholder:text-gray-500 focus:border-primary-500 focus:outline-none"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSavingTitle}
              onClick={() => void handleSaveTitle()}
              className="border-dark-4 bg-dark-3 text-light-1 hover:bg-dark-4"
            >
              {isSavingTitle ? "Saving..." : "Save title"}
            </Button>
          </div>

          <input
            type="search"
            value={memberQuery}
            onChange={(e) => setMemberQuery(e.target.value)}
            placeholder="Filter following by name or @username..."
            className="mt-2 w-full rounded-lg border border-dark-4 bg-dark-1 px-3 py-2 text-small-regular text-light-1 placeholder:text-gray-500 focus:border-primary-500 focus:outline-none"
          />

          <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
            {isLoadingFollowing ? (
              <p className="py-2 text-subtle-medium text-gray-500">
                Loading following accounts...
              </p>
            ) : filteredMemberResults.length === 0 ? (
              <p className="py-2 text-subtle-medium text-gray-500">
                {followingCandidates.length === 0
                  ? "No accounts you follow are outside this chat."
                  : "No matching following accounts."}
              </p>
            ) : (
              filteredMemberResults.map((user) => {
                const checked = selectedMemberIds.includes(user.id);
                return (
                  <label
                    key={user.id}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-dark-4/70 bg-dark-1 px-3 py-2 text-small-regular hover:bg-dark-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <Image
                        src={user.image}
                        alt={user.name}
                        width={28}
                        height={28}
                        className="size-7 rounded-full object-cover"
                      />
                      <div>
                        <span className="font-medium text-light-1">
                          {user.name}
                        </span>
                        <span className="ml-1.5 text-subtle-medium text-gray-500">
                          @{user.username}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-dark-3 px-2 py-0.5 text-[10px] text-light-2">
                        {user.isPrivate
                          ? "Private · Approval"
                          : "Public · Auto-join"}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedMemberIds((prev) =>
                            e.target.checked
                              ? [...prev, user.id]
                              : prev.filter((id) => id !== user.id),
                          );
                        }}
                      />
                    </div>
                  </label>
                );
              })
            )}
          </div>

          {selectedMemberIds.length > 0 && (
            <div className="mt-2.5 flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={isAddingMembers}
                onClick={() => void handleAddMembers()}
                className="bg-primary-500 text-white hover:bg-primary-500/90"
              >
                {isAddingMembers
                  ? "Adding..."
                  : `Add ${selectedMemberIds.length} member(s)`}
              </Button>
            </div>
          )}
        </div>
      )}

      {pendingInvite && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dark-4 bg-dark-2/90 px-4 py-3">
          <p className="text-small-regular text-light-2">
            Your account is private — approve to join{" "}
            <span className="font-semibold text-light-1">{headerTitle}</span>.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isRequestPending}
              onClick={() => handleGroupInviteDecision("approve")}
              className="bg-primary-500 text-white hover:bg-primary-500/90"
            >
              <Check className="mr-1 size-4" aria-hidden="true" />
              Approve &amp; Join
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRequestPending}
              onClick={() => handleGroupInviteDecision("decline")}
              className="border-dark-4 bg-dark-3 text-light-2 hover:bg-dark-4"
            >
              <X className="mr-1 size-4" aria-hidden="true" />
              Decline
            </Button>
          </div>
        </div>
      )}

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
        onScroll={() => {
          if (openMenuMessageId || openReceiptMessageId) {
            closeOverlays();
          }
        }}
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

        {visibleMessages.length === 0 ? (
          <div className="my-auto text-center text-small-regular text-gray-500">
            Start the conversation below.
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.senderId === currentUserId;
            const isMenuOpen = openMenuMessageId === msg.id;

            return (
              <div
                key={msg.id}
                className={`group relative flex min-w-0 items-end gap-2 ${
                  isMine ? "justify-end" : "justify-start"
                }`}
              >
                {!msg.pending && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(event) => {
                        const rect =
                          event.currentTarget.getBoundingClientRect();
                        setOpenReceiptMessageId(null);
                        if (openMenuMessageId === msg.id) {
                          closeOverlays();
                          return;
                        }
                        activeTriggerRef.current = event.currentTarget;
                        setOpenMenuMessageId(msg.id);
                        setMenuAnchor({
                          top: rect.top,
                          left: rect.left,
                          bottom: rect.bottom,
                        });
                      }}
                      aria-label="Message options"
                      aria-expanded={isMenuOpen}
                      className={`mb-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-gray-500 transition-opacity hover:bg-dark-3 hover:text-red-400 ${
                        isMenuOpen
                          ? "bg-dark-3 text-red-400 opacity-100"
                          : "opacity-70 group-hover:opacity-100 sm:opacity-0"
                      }`}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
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
                    <span suppressHydrationWarning>
                      {formatRelativeTime(msg.createdAt)}
                    </span>
                    {isMine && renderReceiptIcon(msg)}
                  </div>
                </div>
              </div>
            );
          })
        )}

        <div ref={bottomRef} />
      </div>

      {activeMenuMsg && menuPosition && (
        <div
          ref={activeMenuRef}
          style={{
            top: `${menuPosition.top}px`,
            left: `${menuPosition.left}px`,
          }}
          className="fixed z-50 w-[188px] rounded-xl border border-dark-4 bg-dark-2 p-1.5 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => void handleDeleteForMe(activeMenuMsg.id)}
            className="flex w-full items-center whitespace-nowrap rounded-lg px-3 py-2 text-left text-subtle-medium text-light-2 transition-colors hover:bg-dark-3"
          >
            Delete for me
          </button>
          {menuPosition.isMine && !activeMenuMsg.isDeleted && (
            <button
              type="button"
              onClick={() => void handleDeleteForEveryone(activeMenuMsg.id)}
              className="flex w-full items-center whitespace-nowrap rounded-lg px-3 py-2 text-left text-subtle-medium text-red-400 transition-colors hover:bg-dark-3"
            >
              Delete for everyone
            </button>
          )}
        </div>
      )}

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
