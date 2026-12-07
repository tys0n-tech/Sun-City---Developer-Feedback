"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ImagePlus,
  Loader2,
  Send,
  Smile,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { useIdeaChat } from "@/hooks/use-idea-chat";
import { canDeleteMessage } from "@/lib/security/rbac";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ImageLightbox, type LightboxImage } from "@/components/ui/lightbox";
import { useToast } from "@/components/ui/toast";
import {
  ChunkedDropzone,
  type UploadedAttachmentItem,
} from "@/components/upload/chunked-dropzone";
import { MessageBubble } from "./message-bubble";
import { EmojiPopover } from "./emoji-popover";
import { MentionPopover } from "./mention-popover";
import type { UserStub } from "@/types/domain";

export function IdeaChatPanel({
  ideaId,
  directoryUsers,
  onIdeaUpdated,
}: {
  ideaId: string;
  directoryUsers: UserStub[];
  onIdeaUpdated?: () => void;
}) {
  const { user, onlineUserIds } = useApp();
  const { pushToast } = useToast();
  const {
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
  } = useIdeaChat({
    ideaId,
    currentUser: user,
    onIdeaUpdated,
  });

  const [draft, setDraft] = useState("");
  const [uploads, setUploads] = useState<UploadedAttachmentItem[]>([]);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [showNewPill, setShowNewPill] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    images: LightboxImage[];
    index: number | null;
  }>({ images: [], index: null });

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(0);

  const allChatImages = useMemo<LightboxImage[]>(() => {
    const imgs: LightboxImage[] = [];
    for (const m of messages) {
      if (m.deleted_at) continue;
      for (const att of m.attachments) {
        imgs.push({ url: att.url, fileName: att.file_name });
      }
    }
    return imgs;
  }, [messages]);

  const scrollToBottom = (smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    setShowNewPill(false);
  };

  useEffect(() => {
    if (messages.length === 0) return;
    const grew = messages.length > prevMsgCountRef.current;
    if (prevMsgCountRef.current === 0) {
      scrollToBottom(false);
    } else if (grew) {
      if (nearBottomRef.current) {
        scrollToBottom(true);
      } else {
        setShowNewPill(true);
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distanceFromBottom < 120;
    if (nearBottomRef.current) setShowNewPill(false);

    if (el.scrollTop < 80 && hasMore && !loadingOlder) {
      const prevScrollHeight = el.scrollHeight;
      void loadOlder().then(() => {
        requestAnimationFrame(() => {
          if (scrollContainerRef.current) {
            const added = scrollContainerRef.current.scrollHeight - prevScrollHeight;
            scrollContainerRef.current.scrollTop += added;
          }
        });
      });
    }
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    emitTyping(val.trim().length > 0);

    const cursor = textareaRef.current?.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursor);
    const mentionMatch = /(?:^|\s)@([a-zA-Z0-9_]*)$/.exec(beforeCursor);
    setMentionQuery(mentionMatch ? mentionMatch[1] ?? "" : null);
  };

  const insertMention = (username: string) => {
    const el = textareaRef.current;
    const cursor = el?.selectionStart ?? draft.length;
    const before = draft.slice(0, cursor);
    const after = draft.slice(cursor);
    const replaced = before.replace(/@([a-zA-Z0-9_]*)$/, `@${username} `);
    setDraft(`${replaced}${after}`);
    setMentionQuery(null);
    requestAnimationFrame(() => el?.focus());
  };

  const hasUploading = uploads.some(
    (u) =>
      u.state === "initializing" ||
      u.state === "uploading" ||
      u.state === "paused" ||
      u.state === "verifying",
  );

  const canSend =
    !hasUploading &&
    !uploads.some((u) => u.state === "error") &&
    (draft.trim().length > 0 ||
      uploads.some((u) => u.state === "completed" && u.sessionId));

  const handleSend = async () => {
    if (!canSend) return;
    const contentToSend = draft;
    const sessionIds = uploads
      .filter((u) => u.state === "completed" && u.sessionId)
      .map((u) => u.sessionId!);

    for (const u of uploads) {
      URL.revokeObjectURL(u.previewUrl);
    }
    setDraft("");
    setUploads([]);
    setShowUploadPanel(false);
    setMentionQuery(null);
    nearBottomRef.current = true;

    await sendMessage(contentToSend, sessionIds);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    try {
      await deleteMessage(deleteTargetId);
      setDeleteTargetId(null);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "ลบข้อความไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeleting(false);
    }
  };

  // Compute read receipts mapped to the last message each remote reader read
  const receiptsByMessageId = useMemo(() => {
    const map = new Map<string, typeof readReceipts>();
    for (const r of readReceipts) {
      if (r.user_id === user?.id) continue;
      let targetId = r.last_read_message_id;
      if (!targetId) {
        const readTs = new Date(r.last_read_at).getTime();
        const latestBefore = [...messages]
          .reverse()
          .find((m) => new Date(m.created_at).getTime() <= readTs);
        targetId = latestBefore?.id ?? null;
      }
      if (targetId) {
        const list = map.get(targetId) ?? [];
        list.push(r);
        map.set(targetId, list);
      }
    }
    return map;
  }, [messages, readReceipts, user?.id]);

  return (
    <Card className="flex h-[680px] flex-col overflow-hidden">
      {/* Chat Header */}
      <div className="flex items-center justify-between border-b border-[#E5E5EA] px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold text-[#1D1D1F]">
            Discussion · แชท Real-time
          </h2>
          <p className="text-xs text-[#86868B]">
            สนทนาและแนบรูปภาพระหว่าง Admin และ Developer ได้ทันทีโดยไม่ต้องรีเฟรช
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium">
          {connectionStatus === "connected" ? (
            <>
              <Wifi className="h-3.5 w-3.5 text-[#34C759]" />
              <span className="text-[#1D1D1F]">เชื่อมต่อแล้ว</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-[#FF9500] animate-pulse" />
              <span className="text-[#B25000]">กำลังเชื่อมต่อใหม่...</span>
            </>
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 space-y-4 overflow-y-auto bg-[#F5F5F7]/55 px-4 py-5 sm:px-5"
      >
        {hasMore && (
          <div className="flex justify-center pb-2">
            <Button
              variant="secondary"
              size="sm"
              loading={loadingOlder}
              onClick={() => void loadOlder()}
            >
              โหลดข้อความเก่ากว่า
            </Button>
          </div>
        )}

        {loadingInitial ? (
          <div className="flex h-full items-center justify-center text-sm text-[#86868B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#007AFF]" />
            กำลังโหลดบทสนทนา...
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-[#1D1D1F]">
              ยังไม่มีข้อความในห้องสนทนานี้
            </p>
            <p className="mt-1 text-xs text-[#86868B]">
              ส่งข้อความแรกหรือพิมพ์ @username เพื่อกล่าวถึงสมาชิกในทีม
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <MessageBubble
              key={`${msg.sender_id}:${msg.client_message_id}`}
              message={msg}
              isOwn={msg.sender_id === user?.id}
              isOnline={onlineUserIds.has(msg.sender_id)}
              canDelete={
                user
                  ? canDeleteMessage(user.role, user.id, msg.sender_id)
                  : false
              }
              seenBy={receiptsByMessageId.get(msg.id) ?? []}
              onOpenImage={(url, fileName) => {
                const idx = allChatImages.findIndex((i) => i.url === url);
                setLightboxState({
                  images: idx >= 0 ? allChatImages : [{ url, fileName }],
                  index: idx >= 0 ? idx : 0,
                });
              }}
              onRetry={(m) => void retryMessage(m)}
              onDelete={(id) => setDeleteTargetId(id)}
            />
          ))
        )}

        {showNewPill && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="sticky bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 py-1.5 text-xs font-medium text-white shadow-md cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" /> ข้อความใหม่
          </button>
        )}
      </div>

      {/* Typing Indicator */}
      {typingUsers.length > 0 && (
        <div className="border-t border-[#F2F2F7] bg-white px-5 py-1.5 text-xs text-[#86868B]">
          <span className="font-medium text-[#1D1D1F]">
            {typingUsers.map((u) => u.displayName).join(", ")}
          </span>{" "}
          กำลังพิมพ์...
        </div>
      )}

      {/* Optional Multi-Image Chunked Uploader Tray */}
      {(showUploadPanel || uploads.length > 0) && (
        <div className="border-t border-[#E5E5EA] bg-[#F5F5F7]/70 p-3">
          <ChunkedDropzone
            context="message"
            ideaId={ideaId}
            maxFiles={5}
            compact
            items={uploads}
            onItemsChange={setUploads}
          />
        </div>
      )}

      {/* Composer */}
      <div className="relative border-t border-[#E5E5EA] bg-white p-3">
        <EmojiPopover
          open={showEmoji}
          onSelect={(emoji) => {
            setDraft((prev) => `${prev}${emoji}`);
            textareaRef.current?.focus();
          }}
          onClose={() => setShowEmoji(false)}
        />

        <MentionPopover
          users={directoryUsers}
          query={mentionQuery}
          onSelect={insertMention}
        />

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => setShowUploadPanel((s) => !s)}
            title="แนบรูปภาพ (รองรับหลายรูป)"
            className={`mb-1 rounded-xl p-2 transition-colors cursor-pointer ${
              showUploadPanel || uploads.length > 0
                ? "bg-[#007AFF]/10 text-[#007AFF]"
                : "text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
            }`}
          >
            <ImagePlus className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowEmoji((s) => !s)}
            title="ใส่อิโมจิ"
            className={`mb-1 rounded-xl p-2 transition-colors cursor-pointer ${
              showEmoji
                ? "bg-[#007AFF]/10 text-[#007AFF]"
                : "text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
            }`}
          >
            <Smile className="h-5 w-5" />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="พิมพ์ข้อความ... (Enter ส่ง · Shift+Enter ขึ้นบรรทัดใหม่ · พิมพ์ @ เพื่อแท็ก)"
            className="apple-input max-h-32 min-h-[42px] flex-1 resize-none px-3.5 py-2.5 text-sm leading-snug"
          />

          <Button
            size="md"
            disabled={!canSend}
            onClick={() => void handleSend()}
            className="mb-0.5 shrink-0"
            aria-label="ส่งข้อความ"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        title="ลบข้อความนี้?"
        description="ข้อความและรูปภาพที่แนบในข้อความนี้จะถูกซ่อนออกจากห้องสนทนาอย่างถาวร"
        confirmLabel="ลบข้อความ"
      />

      <ImageLightbox
        images={lightboxState.images}
        initialIndex={lightboxState.index}
        onClose={() => setLightboxState({ images: [], index: null })}
      />
    </Card>
  );
}
