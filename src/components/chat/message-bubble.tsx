"use client";

import React from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/badge";
import { formatAuthorName, formatDateTimeTh } from "@/lib/format";
import type { ClientChatMessage } from "@/lib/chat/reconcile";
import type { ReadReceiptDTO } from "@/types/domain";

function renderMessageWithMentions(content: string, isOwn: boolean) {
  const parts = content.split(/(@[a-zA-Z0-9_]{3,32})/g);
  return parts.map((part, idx) => {
    if (part.startsWith("@")) {
      return (
        <span
          key={idx}
          className={`rounded px-1 font-semibold ${
            isOwn
              ? "bg-white/20 text-white"
              : "bg-[#007AFF]/10 text-[#007AFF]"
          }`}
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MessageBubble({
  message,
  isOwn,
  isOnline,
  canDelete,
  seenBy,
  onOpenImage,
  onRetry,
  onDelete,
}: {
  message: ClientChatMessage;
  isOwn: boolean;
  isOnline: boolean;
  canDelete: boolean;
  seenBy: ReadReceiptDTO[];
  onOpenImage: (url: string, fileName: string) => void;
  onRetry: (msg: ClientChatMessage) => void;
  onDelete: (messageId: string) => void;
}) {
  const isDeleted = Boolean(message.deleted_at);
  const isDeveloperSide =
    message.sender.role === "developer" ||
    message.sender.role === "super_admin";

  return (
    <div
      className={`group flex gap-2.5 ${isOwn ? "flex-row-reverse" : "flex-row"}`}
    >
      <div className="mt-1 shrink-0">
        <UserAvatar
          name={message.sender.display_name}
          avatarUrl={message.sender.avatar_url}
          size="sm"
          online={isOnline}
        />
      </div>

      <div
        className={`flex max-w-[82%] flex-col sm:max-w-[74%] ${
          isOwn ? "items-end" : "items-start"
        }`}
      >
        <div
          className={`mb-1 flex items-center gap-1.5 px-1 ${
            isOwn ? "flex-row-reverse" : "flex-row"
          }`}
        >
          <span className="text-xs font-semibold text-[#1D1D1F]">
            {formatAuthorName(message.sender)}
          </span>
          <RoleBadge role={message.sender.role} />
          <span className="text-[11px] text-[#86868B]">
            {formatDateTimeTh(message.created_at)}
          </span>
        </div>

        <div className="flex items-end gap-1.5">
          {isOwn && canDelete && !isDeleted && message.deliveryState === "sent" && (
            <button
              type="button"
              onClick={() => onDelete(message.id)}
              title="ลบข้อความ"
              className="mb-1 rounded-full p-1 text-[#86868B] opacity-0 group-hover:opacity-100 hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] transition-all cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <div
            className={`rounded-[18px] px-4 py-2.5 text-sm leading-relaxed transition-all ${
              isDeleted
                ? "border border-dashed border-[#D2D2D7] bg-[#F5F5F7] italic text-[#86868B]"
                : isOwn
                  ? "bg-[#007AFF] text-white rounded-br-[6px] shadow-[0_2px_8px_rgba(0,122,255,0.18)]"
                  : isDeveloperSide
                    ? "bg-white text-[#1D1D1F] border border-[#007AFF]/25 rounded-bl-[6px] shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
                    : "bg-white text-[#1D1D1F] border border-[#E5E5EA] rounded-bl-[6px] shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
            }`}
          >
            {isDeleted ? (
              <span>ข้อความนี้ถูกลบแล้ว</span>
            ) : (
              <>
                {message.content && (
                  <p className="whitespace-pre-wrap break-words">
                    {renderMessageWithMentions(message.content, isOwn)}
                  </p>
                )}

                {message.attachments.length > 0 && (
                  <div
                    className={`${message.content ? "mt-2.5" : ""} grid gap-2 ${
                      message.attachments.length === 1
                        ? "grid-cols-1"
                        : "grid-cols-2"
                    }`}
                  >
                    {message.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => onOpenImage(att.url, att.file_name)}
                        className="overflow-hidden rounded-[12px] border border-black/10 bg-black/5 cursor-pointer hover:opacity-95 transition-opacity"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={att.url}
                          alt={att.file_name}
                          loading="lazy"
                          className="max-h-56 w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {!isOwn && canDelete && !isDeleted && (
            <button
              type="button"
              onClick={() => onDelete(message.id)}
              title="ลบข้อความ"
              className="mb-1 rounded-full p-1 text-[#86868B] opacity-0 group-hover:opacity-100 hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] transition-all cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Delivery state & read receipts */}
        <div className="mt-1 flex items-center gap-2 px-1">
          {isOwn && message.deliveryState === "sending" && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#86868B]">
              <Clock className="h-3 w-3 animate-pulse" /> กำลังส่ง...
            </span>
          )}
          {isOwn && message.deliveryState === "failed" && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#FF3B30]">
              <AlertCircle className="h-3 w-3" />
              {message.errorText || "ส่งไม่สำเร็จ"}
              <button
                type="button"
                onClick={() => onRetry(message)}
                className="inline-flex items-center gap-0.5 font-semibold underline cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" /> ลองใหม่
              </button>
            </span>
          )}
          {isOwn && message.deliveryState === "sent" && !isDeleted && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#86868B]">
              {seenBy.length > 0 ? (
                <>
                  <CheckCheck className="h-3.5 w-3.5 text-[#007AFF]" />
                  <span>
                    อ่านแล้วโดย{" "}
                    {seenBy
                      .slice(0, 2)
                      .map((r) => r.user.display_name)
                      .join(", ")}
                    {seenBy.length > 2 ? ` +${seenBy.length - 2}` : ""}
                  </span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>ส่งแล้ว</span>
                </>
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
