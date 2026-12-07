import { IDEA_CODE_PREFIX } from "@/types/domain";

export function formatIdeaCode(ideaNumber: number): string {
  const safe = Math.max(0, Math.floor(ideaNumber));
  return `${IDEA_CODE_PREFIX}-${String(safe).padStart(4, "0")}`;
}

export function formatAuthorName(user: {
  display_name: string;
  deleted_at: string | null;
}): string {
  if (user.deleted_at) {
    return `${user.display_name} (บัญชีถูกลบ)`;
  }
  return user.display_name;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return idx === 0 ? `${Math.round(value)} B` : `${value.toFixed(1)} ${units[idx]}`;
}

export function sanitizeFileName(rawName: string): string {
  const base = rawName.replace(/\\/g, "/").split("/").pop() ?? "";
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_.-]+/, "")
    .replace(/[_-]+(?=\.[^.]+$)/, "")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "file";
}

export function formatRelativeTimeTh(isoDate: string): string {
  const date = new Date(isoDate);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return "เมื่อสักครู่";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} นาทีที่แล้ว`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} ชั่วโมงที่แล้ว`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)} วันที่แล้ว`;
  return date.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTimeTh(isoDate: string): string {
  return new Date(isoDate).toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
