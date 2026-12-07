"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import {
  reconcileMessages,
  shouldMarkMessageRead,
  type ClientChatMessage,
} from "@/lib/chat/reconcile";
import type {
  ChatMessageDTO,
  ReadReceiptDTO,
  UserProfile,
} from "@/types/domain";

export interface TypingUser {
  userId: string;
  displayName: string;
  role: string;
}

export type RealtimeConnectionStatus =
  | "connected"
  | "reconnecting"
  | "disconnected";

export function useIdeaChat(options: {
  ideaId: string;
  currentUser: UserProfile | null;
  onIdeaUpdated?: () => void;
}) {
  const { ideaId, currentUser, onIdeaUpdated } = options;
  const [messages, setMessages] = useState<ClientChatMessage[]>([]);
  const [readReceipts, setReadReceipts] = useState<ReadReceiptDTO[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [connectionStatus, setConnectionStatus] =
    useState<RealtimeConnectionStatus>("connected");

  const channelRef = useRef<ReturnType<
    ReturnType<typeof createBrowserSupabaseClient>["channel"]
  > | null>(null);
  const onIdeaUpdatedRef = useRef(onIdeaUpdated);
  onIdeaUpdatedRef.current = onIdeaUpdated;

  const lastTypingEmitRef = useRef<number>(0);
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const hadDroppedRef = useRef(false);
  const lastMarkedMessageIdRef = useRef<string | null>(null);
  const markReadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef<ClientChatMessage[]>([]);
  messagesRef.current = messages;

  const toClientMessages = (rows: ChatMessageDTO[]): ClientChatMessage[] =>
    rows.map((m) => ({ ...m, deliveryState: "sent" }));

  const markRead = useCallback(
    (lastMessageId?: string | null) => {
      if (!currentUser) return;
      if (
        !shouldMarkMessageRead(
          lastMessageId,
          lastMarkedMessageIdRef.current,
          typeof document !== "undefined" ? document.visibilityState : "hidden",
        )
      ) {
        return;
      }

      if (markReadTimerRef.current) clearTimeout(markReadTimerRef.current);
      markReadTimerRef.current = setTimeout(() => {
        if (!lastMessageId || lastMessageId === lastMarkedMessageIdRef.current) {
          return;
        }
        lastMarkedMessageIdRef.current = lastMessageId;
        void fetch(`/api/ideas/${ideaId}/read`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lastReadMessageId: lastMessageId }),
        }).catch(() => {
          lastMarkedMessageIdRef.current = null;
        });
      }, 350);
    },
    [currentUser, ideaId],
  );

  const fetchLatest = useCallback(
    async (opts?: { afterIso?: string; skipMarkRead?: boolean }) => {
      const afterIso = opts?.afterIso;
      const qs = afterIso
        ? `?after=${encodeURIComponent(afterIso)}`
        : "?limit=40";
      const res = await fetch(`/api/ideas/${ideaId}/messages${qs}`);
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: {
          messages: ChatMessageDTO[];
          hasMore: boolean;
          readReceipts: ReadReceiptDTO[];
        };
      };
      if (!json.data) return;

      const incoming = toClientMessages(json.data.messages);
      if (afterIso) {
        if (incoming.length > 0) {
          setMessages((prev) => reconcileMessages(prev, incoming));
        }
      } else {
        setMessages((prev) => reconcileMessages(prev, incoming));
        setHasMore(json.data.hasMore);
      }
      setReadReceipts(json.data.readReceipts);

      if (!opts?.skipMarkRead) {
        const last = json.data.messages[json.data.messages.length - 1];
        if (last) {
          markRead(last.id);
        }
      }
    },
    [ideaId, markRead],
  );

  const loadOlder = useCallback(async () => {
    const oldest = messagesRef.current[0];
    if (!oldest || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/ideas/${ideaId}/messages?before=${encodeURIComponent(oldest.created_at)}&limit=40`,
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: { messages: ChatMessageDTO[]; hasMore: boolean };
      };
      if (json.data) {
        setMessages((prev) =>
          reconcileMessages(prev, toClientMessages(json.data!.messages)),
        );
        setHasMore(json.data.hasMore);
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMore, ideaId, loadingOlder]);

  useEffect(() => {
    // Reset thread state cleanly on idea navigation (prevents cross-idea message leakage)
    setMessages([]);
    setReadReceipts([]);
    setTypingUsers([]);
    setHasMore(false);
    lastMarkedMessageIdRef.current = null;
    hadDroppedRef.current = false;

    if (!currentUser || !ideaId) return;
    let active = true;

    setLoadingInitial(true);
    void fetchLatest().finally(() => {
      if (active) setLoadingInitial(false);
    });

    if (!isSupabaseConfigured()) return;

    const supabase = createBrowserSupabaseClient();
    const channel = supabase.channel(`nexus:idea:${ideaId}`);
    channelRef.current = channel;

    const refreshTail = (skipMarkRead = false) => {
      const lastSent = [...messagesRef.current]
        .reverse()
        .find((m) => !m.id.startsWith("temp-"));
      const since = lastSent
        ? new Date(new Date(lastSent.created_at).getTime() - 5000).toISOString()
        : undefined;
      void fetchLatest({ afterIso: since, skipMarkRead });
    };

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `idea_id=eq.${ideaId}`,
        },
        (payload) => {
          if (payload.eventType === "UPDATE") {
            const updated = payload.new as {
              id: string;
              deleted_at: string | null;
              content: string;
            };
            if (updated.deleted_at) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === updated.id
                    ? { ...m, deleted_at: updated.deleted_at, content: "", attachments: [] }
                    : m,
                ),
              );
              return;
            }
          }
          refreshTail(false);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "message_attachments",
          filter: `idea_id=eq.${ideaId}`,
        },
        () => {
          refreshTail(true);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "ideas",
          filter: `id=eq.${ideaId}`,
        },
        () => {
          onIdeaUpdatedRef.current?.();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "read_receipts",
          filter: `idea_id=eq.${ideaId}`,
        },
        () => {
          // Only refresh receipts; NEVER re-trigger markRead() (prevents infinite loop)
          refreshTail(true);
        },
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const data = payload as TypingUser & { isTyping: boolean };
        if (!data?.userId || data.userId === currentUser.id) return;

        const existingTimer = typingTimersRef.current.get(data.userId);
        if (existingTimer) clearTimeout(existingTimer);

        if (!data.isTyping) {
          setTypingUsers((prev) => prev.filter((u) => u.userId !== data.userId));
          return;
        }

        setTypingUsers((prev) => {
          if (prev.some((u) => u.userId === data.userId)) return prev;
          return [
            ...prev,
            {
              userId: data.userId,
              displayName: data.displayName,
              role: data.role,
            },
          ];
        });

        const timer = setTimeout(() => {
          setTypingUsers((prev) => prev.filter((u) => u.userId !== data.userId));
          typingTimersRef.current.delete(data.userId);
        }, 3200);
        typingTimersRef.current.set(data.userId, timer);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnectionStatus("connected");
          if (hadDroppedRef.current) {
            hadDroppedRef.current = false;
            refreshTail(false);
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          hadDroppedRef.current = true;
          setConnectionStatus("reconnecting");
        } else if (status === "CLOSED") {
          hadDroppedRef.current = true;
          setConnectionStatus("disconnected");
        }
      });

    const handleOnline = () => {
      setConnectionStatus("connected");
      refreshTail(false);
    };
    const handleOffline = () => {
      hadDroppedRef.current = true;
      setConnectionStatus("disconnected");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      active = false;
      if (markReadTimerRef.current) clearTimeout(markReadTimerRef.current);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      for (const timer of typingTimersRef.current.values()) {
        clearTimeout(timer);
      }
      typingTimersRef.current.clear();
      void supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [currentUser, fetchLatest, ideaId]);

  const emitTyping = useCallback(
    (isTyping: boolean) => {
      if (!currentUser || !channelRef.current) return;
      const now = Date.now();
      if (isTyping && now - lastTypingEmitRef.current < 1400) return;
      lastTypingEmitRef.current = now;
      void channelRef.current.send({
        type: "broadcast",
        event: "typing",
        payload: {
          userId: currentUser.id,
          displayName: currentUser.display_name,
          role: currentUser.role,
          isTyping,
        },
      });
    },
    [currentUser],
  );

  const sendMessage = useCallback(
    async (
      content: string,
      uploadSessionIds: string[] = [],
      existingClientMessageId?: string,
    ) => {
      if (!currentUser) return;
      const clientMessageId =
        existingClientMessageId ?? crypto.randomUUID();
      const optimistic: ClientChatMessage = {
        id: `temp-${clientMessageId}`,
        idea_id: ideaId,
        sender_id: currentUser.id,
        client_message_id: clientMessageId,
        content: content.trim(),
        mentioned_user_ids: [],
        edited_at: null,
        created_at: new Date().toISOString(),
        deleted_at: null,
        sender: {
          id: currentUser.id,
          username: currentUser.username,
          display_name: currentUser.display_name,
          avatar_url: currentUser.avatar_url,
          role: currentUser.role,
          deleted_at: null,
        },
        attachments: [],
        deliveryState: "sending",
        retryUploadSessionIds: uploadSessionIds,
      };

      setMessages((prev) => reconcileMessages(prev, [optimistic]));
      emitTyping(false);

      try {
        const res = await fetch(`/api/ideas/${ideaId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientMessageId,
            content: content.trim(),
            uploadSessionIds,
          }),
        });
        const json = (await res.json()) as {
          data?: { message: ChatMessageDTO };
          error?: { message?: string };
        };
        if (!res.ok || !json.data?.message) {
          throw new Error(json.error?.message || "ส่งข้อความไม่สำเร็จ");
        }
        lastMarkedMessageIdRef.current = json.data.message.id;
        setMessages((prev) =>
          reconcileMessages(prev, [
            { ...json.data!.message, deliveryState: "sent" },
          ]),
        );
      } catch (err) {
        const errorText =
          err instanceof Error ? err.message : "ส่งข้อความไม่สำเร็จ";
        setMessages((prev) =>
          prev.map((m) =>
            m.client_message_id === clientMessageId
              ? { ...m, deliveryState: "failed", errorText }
              : m,
          ),
        );
      }
    },
    [currentUser, emitTyping, ideaId],
  );

  const retryMessage = useCallback(
    async (msg: ClientChatMessage) => {
      await sendMessage(
        msg.content,
        msg.retryUploadSessionIds ?? [],
        msg.client_message_id,
      );
    },
    [sendMessage],
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      const res = await fetch(`/api/ideas/${ideaId}/messages/${messageId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message || "ไม่สามารถลบข้อความได้");
      }
      const now = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, deleted_at: now, content: "", attachments: [] }
            : m,
        ),
      );
    },
    [ideaId],
  );

  return {
    messages,
    readReceipts,
    hasMore,
    loadingInitial,
    loadingOlder,
    typingUsers,
    connectionStatus,
    sendMessage,
    retryMessage,
    deleteMessage,
    loadOlder,
    emitTyping,
    markRead,
  };
}
