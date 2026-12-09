import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, UploadCloud, X } from "lucide-react";
import { uploadImageToStorage } from "@/lib/api";
import { formatFileSize, resolveFileMimeType } from "@/lib/format";

export interface DesktopUploadedFile {
  localId: string;
  file: File;
  previewUrl: string;
  status: "uploading" | "completed" | "error";
  error?: string;
  uploaded?: {
    storage_key: string;
    file_name: string;
    mime_type: string;
    file_size: number;
    url: string;
  };
}

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function ImageDropzone({
  userId,
  folder,
  maxFiles = 6,
  compact = false,
  items,
  onChange,
}: {
  userId: string;
  folder: "ideas" | "resolutions" | "messages" | "avatars";
  maxFiles?: number;
  compact?: boolean;
  items: DesktopUploadedFile[];
  onChange: React.Dispatch<React.SetStateAction<DesktopUploadedFile[]>>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const enqueue = (rawList: FileList | File[]) => {
    setNotice(null);
    const files = Array.from(rawList).filter((f) =>
      ALLOWED.has(resolveFileMimeType(f)),
    );
    if (files.length === 0) {
      setNotice("รองรับเฉพาะไฟล์รูปภาพ JPEG, PNG, WebP หรือ GIF เท่านั้น");
      return;
    }
    const available = Math.max(0, maxFiles - items.length);
    if (available === 0) {
      setNotice(`แนบได้สูงสุด ${maxFiles} รูป`);
      return;
    }
    const picked = files.slice(0, available);
    const newEntries: DesktopUploadedFile[] = picked.map((file) => ({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      status: "uploading",
    }));
    onChange((prev) => [...prev, ...newEntries]);

    for (const entry of newEntries) {
      void uploadImageToStorage(entry.file, folder, userId)
        .then((uploaded) => {
          onChange((prev) =>
            prev.map((i) =>
              i.localId === entry.localId
                ? { ...i, status: "completed", uploaded }
                : i,
            ),
          );
        })
        .catch((err) => {
          onChange((prev) =>
            prev.map((i) =>
              i.localId === entry.localId
                ? {
                    ...i,
                    status: "error",
                    error: err instanceof Error ? err.message : "อัปโหลดไม่สำเร็จ",
                  }
                : i,
            ),
          );
        });
    }
  };

  const extractFiles = (dt: DataTransfer | null): File[] => {
    if (!dt) return [];
    if (dt.files?.length) return Array.from(dt.files);
    if (dt.items?.length) {
      return Array.from(dt.items)
        .filter((i) => i.kind === "file")
        .map((i) => i.getAsFile())
        .filter((f): f is File => Boolean(f));
    }
    return [];
  };

  return (
    <div className="space-y-2.5">
      <div
        role="button"
        tabIndex={0}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
          if (!dragging) setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragDepth.current = 0;
          setDragging(false);
          const dropped = extractFiles(e.dataTransfer);
          if (dropped.length > 0) enqueue(dropped);
          else setNotice("ไม่พบไฟล์รูปภาพจากการลาก (ลองคลิกเลือกไฟล์หรือกด Ctrl+V)");
        }}
        onPaste={(e) => {
          const pasted = extractFiles(e.clipboardData);
          if (pasted.length > 0) {
            e.preventDefault();
            enqueue(pasted);
          }
        }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-[16px] border-2 border-dashed transition-all ${
          dragging
            ? "border-[#007AFF] bg-[#007AFF]/[0.06]"
            : "border-[#D2D2D7] bg-[#F5F5F7]/50 hover:border-[#007AFF]/60 hover:bg-white"
        } ${compact ? "px-4 py-4" : "px-6 py-7"}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
          multiple={maxFiles > 1}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              enqueue(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <div className="pointer-events-none mb-2 flex h-9 w-9 items-center justify-center rounded-2xl border border-[#E5E5EA] bg-white text-[#007AFF] shadow-sm">
          <UploadCloud className="h-4.5 w-4.5" />
        </div>
        <p className="pointer-events-none text-xs font-medium text-[#1D1D1F]">
          {dragging
            ? "ปล่อยเพื่ออัปโหลดรูปภาพ"
            : "ลากรูปภาพมาวาง คลิกเลือกไฟล์ หรือ Ctrl+V"}
        </p>
        <p className="pointer-events-none mt-0.5 text-[11px] text-[#86868B]">
          รองรับ JPEG, PNG, WebP, GIF (สูงสุด {maxFiles} รูป)
        </p>
      </div>

      {notice && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-[#D70015]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {notice}
        </p>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.localId}
              className="flex items-center gap-2.5 rounded-[12px] border border-[#E5E5EA] bg-white p-2"
            >
              <img
                src={item.previewUrl}
                alt={item.file.name}
                className="h-12 w-12 shrink-0 rounded-[9px] border border-[#E5E5EA] object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[#1D1D1F]">
                  {item.file.name}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#86868B]">
                  <span>{formatFileSize(item.file.size)}</span>
                  {item.status === "uploading" && (
                    <span className="inline-flex items-center gap-1 text-[#007AFF]">
                      <Loader2 className="h-3 w-3 animate-spin" /> กำลังอัปโหลด
                    </span>
                  )}
                  {item.status === "completed" && (
                    <span className="inline-flex items-center gap-0.5 text-[#34C759]">
                      <CheckCircle2 className="h-3 w-3" /> พร้อมส่ง
                    </span>
                  )}
                  {item.status === "error" && (
                    <span className="truncate text-[#FF3B30]">
                      {item.error || "ผิดพลาด"}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(item.previewUrl);
                  onChange((prev) => prev.filter((x) => x.localId !== item.localId));
                }}
                className="rounded-full p-1 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
