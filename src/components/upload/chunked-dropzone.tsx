"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Pause,
  Play,
  RefreshCw,
  UploadCloud,
  X,
} from "lucide-react";
import {
  uploadFileChunked,
  type ChunkedUploadHandle,
  type UploadTaskState,
} from "@/lib/upload/chunked-uploader";
import { formatFileSize } from "@/lib/format";
import type { StorageProviderType, UploadContext } from "@/types/database";

export interface UploadedAttachmentItem {
  localId: string;
  file: File;
  previewUrl: string;
  sessionId?: string;
  provider?: StorageProviderType;
  percent: number;
  chunkIndex: number;
  totalChunks: number;
  state: UploadTaskState;
  error?: string;
  handle?: ChunkedUploadHandle;
}

export function ChunkedDropzone({
  context,
  ideaId,
  maxFiles = 10,
  compact = false,
  items,
  onItemsChange,
}: {
  context: UploadContext;
  ideaId?: string | null;
  maxFiles?: number;
  compact?: boolean;
  items: UploadedAttachmentItem[];
  onItemsChange: React.Dispatch<React.SetStateAction<UploadedAttachmentItem[]>>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const startUploadForItem = useCallback(
    (localId: string, file: File) => {
      const handle = uploadFileChunked({
        file,
        context,
        ideaId,
        onProgress: (ev) => {
          onItemsChange((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? {
                    ...item,
                    sessionId: ev.sessionId ?? item.sessionId,
                    provider: ev.provider ?? item.provider,
                    percent: ev.percent,
                    chunkIndex: ev.chunkIndex,
                    totalChunks: ev.totalChunks,
                    state: ev.state,
                    error: ev.error,
                  }
                : item,
            ),
          );
        },
      });

      onItemsChange((prev) =>
        prev.map((item) =>
          item.localId === localId ? { ...item, handle } : item,
        ),
      );

      handle.promise
        .then((res) => {
          onItemsChange((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? {
                    ...item,
                    sessionId: res.sessionId,
                    provider: res.provider,
                    percent: 100,
                    state: "completed",
                    error: undefined,
                  }
                : item,
            ),
          );
        })
        .catch((err) => {
          const message =
            err instanceof Error ? err.message : "อัปโหลดไฟล์ไม่สำเร็จ";
          onItemsChange((prev) =>
            prev.map((item) =>
              item.localId === localId && item.state !== "completed"
                ? { ...item, state: "error", error: message }
                : item,
            ),
          );
        });
    },
    [context, ideaId, onItemsChange],
  );

  const enqueueFiles = useCallback(
    (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList).filter((f) =>
        f.type.startsWith("image/"),
      );
      if (incoming.length === 0) return;

      const available = Math.max(0, maxFiles - items.length);
      const selected = incoming.slice(0, available);
      const newItems: UploadedAttachmentItem[] = selected.map((file) => ({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        percent: 0,
        chunkIndex: 0,
        totalChunks: 1,
        state: "initializing",
      }));

      onItemsChange((prev) => [...prev, ...newItems]);
      for (const item of newItems) {
        startUploadForItem(item.localId, item.file);
      }
    },
    [items.length, maxFiles, onItemsChange, startUploadForItem],
  );

  const removeItem = (item: UploadedAttachmentItem) => {
    item.handle?.abort();
    URL.revokeObjectURL(item.previewUrl);
    if (item.sessionId && item.state === "completed") {
      void fetch(`/api/uploads/${item.sessionId}`, { method: "DELETE" }).catch(
        () => {},
      );
    }
    onItemsChange((prev) => prev.filter((i) => i.localId !== item.localId));
  };

  const togglePause = (item: UploadedAttachmentItem) => {
    if (!item.handle) return;
    if (item.state === "paused") {
      item.handle.resume();
      onItemsChange((prev) =>
        prev.map((i) =>
          i.localId === item.localId ? { ...i, state: "uploading" } : i,
        ),
      );
    } else if (item.state === "uploading") {
      item.handle.pause();
      onItemsChange((prev) =>
        prev.map((i) =>
          i.localId === item.localId ? { ...i, state: "paused" } : i,
        ),
      );
    }
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) {
            enqueueFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => inputRef.current?.click()}
        className={`group flex cursor-pointer flex-col items-center justify-center rounded-[16px] border-2 border-dashed transition-all duration-150 ${
          dragging
            ? "border-[#007AFF] bg-[#007AFF]/[0.05]"
            : "border-[#D2D2D7] bg-[#F5F5F7]/50 hover:border-[#007AFF]/60 hover:bg-white"
        } ${compact ? "px-4 py-4" : "px-6 py-8"}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple={maxFiles > 1}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              enqueueFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-[#007AFF] shadow-sm border border-[#E5E5EA] group-hover:scale-105 transition-transform">
          <UploadCloud className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-[#1D1D1F]">
          ลากรูปภาพมาวาง หรือคลิกเพื่อเลือกไฟล์
        </p>
        <p className="mt-0.5 text-xs text-[#86868B]">
          รองรับ JPEG, PNG, WebP, GIF · หั่นไฟล์อัปโหลดอัตโนมัติ (สูงสุด {maxFiles} รูป)
        </p>
      </div>

      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.localId}
              className="flex items-center gap-3 rounded-[14px] border border-[#E5E5EA] bg-white p-2.5"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.previewUrl}
                alt={item.file.name}
                className="h-14 w-14 shrink-0 rounded-[10px] object-cover border border-[#E5E5EA] bg-[#F5F5F7]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-medium text-[#1D1D1F]">
                    {item.file.name}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    {(item.state === "uploading" || item.state === "paused") && (
                      <button
                        type="button"
                        onClick={() => togglePause(item)}
                        className="rounded-full p-1 text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] cursor-pointer"
                        title={item.state === "paused" ? "ดำเนินการต่อ" : "พักชั่วคราว"}
                      >
                        {item.state === "paused" ? (
                          <Play className="h-3.5 w-3.5" />
                        ) : (
                          <Pause className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    {item.state === "error" && (
                      <button
                        type="button"
                        onClick={() => startUploadForItem(item.localId, item.file)}
                        className="rounded-full p-1 text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer"
                        title="ลองอัปโหลดใหม่"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeItem(item)}
                      className="rounded-full p-1 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] cursor-pointer"
                      title="ลบรูป"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-1 flex items-center gap-2 text-[11px] text-[#86868B]">
                  <span>{formatFileSize(item.file.size)}</span>
                  {item.provider && (
                    <span className="rounded bg-[#F5F5F7] px-1.5 py-0.5 text-[10px] font-medium">
                      {item.provider === "google_drive" ? "Google Drive" : "Supabase"}
                    </span>
                  )}
                  {item.state === "uploading" && (
                    <span className="text-[#007AFF] font-medium">
                      ชิ้น {item.chunkIndex}/{item.totalChunks} ({item.percent}%)
                    </span>
                  )}
                  {item.state === "verifying" && (
                    <span className="text-[#007AFF]">กำลังตรวจสอบไฟล์...</span>
                  )}
                  {item.state === "completed" && (
                    <span className="inline-flex items-center gap-0.5 text-[#34C759] font-medium">
                      <CheckCircle2 className="h-3 w-3" /> พร้อมส่ง
                    </span>
                  )}
                </div>

                {item.state === "error" ? (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-[#FF3B30]">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.error || "อัปโหลดไม่สำเร็จ"}</span>
                  </p>
                ) : (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F2F2F7]">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        item.state === "completed"
                          ? "bg-[#34C759]"
                          : item.state === "paused"
                            ? "bg-[#FF9500]"
                            : "bg-[#007AFF]"
                      }`}
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
