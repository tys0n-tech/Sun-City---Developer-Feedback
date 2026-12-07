import { AppError } from "@/lib/errors";

export const DRIVE_CHUNK_GRANULARITY = 256 * 1024; // 262,144 bytes (Google Drive Resumable API requirement)
export const MIN_DRIVE_CHUNK_BYTES = 1024 * 1024; // 1 MB
export const MAX_DRIVE_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB (safely below Vercel's 4.5 MB cap)
export const DEFAULT_DRIVE_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB
export const SUPABASE_TUS_CHUNK_BYTES = 6 * 1024 * 1024; // 6 MB (mandatory on hosted Supabase Storage TUS)

export interface ChunkRange {
  index: number;
  start: number;
  end: number;
  size: number;
}

export function normalizeDriveChunkSize(rawBytes: number): number {
  if (!Number.isFinite(rawBytes) || rawBytes <= 0) {
    return DEFAULT_DRIVE_CHUNK_BYTES;
  }
  const clamped = Math.min(
    MAX_DRIVE_CHUNK_BYTES,
    Math.max(MIN_DRIVE_CHUNK_BYTES, Math.floor(rawBytes)),
  );
  const rounded =
    Math.round(clamped / DRIVE_CHUNK_GRANULARITY) * DRIVE_CHUNK_GRANULARITY;
  return Math.min(
    MAX_DRIVE_CHUNK_BYTES,
    Math.max(MIN_DRIVE_CHUNK_BYTES, rounded),
  );
}

export function computeChunkRanges(
  totalSize: number,
  chunkSize: number,
  startOffset = 0,
): ChunkRange[] {
  if (totalSize <= 0 || chunkSize <= 0) return [];
  const safeOffset = Math.max(0, Math.min(totalSize, Math.floor(startOffset)));
  const ranges: ChunkRange[] = [];
  let cursor = safeOffset;
  let index = Math.floor(safeOffset / chunkSize);

  while (cursor < totalSize) {
    const end = Math.min(totalSize - 1, cursor + chunkSize - 1);
    ranges.push({
      index,
      start: cursor,
      end,
      size: end - cursor + 1,
    });
    cursor = end + 1;
    index += 1;
  }

  return ranges;
}

export function parseContentRangeHeader(header: string): {
  start: number;
  end: number;
  total: number;
} {
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(header.trim());
  if (!match) {
    throw new AppError(
      "INVALID_CONTENT_RANGE",
      "Content-Range header ไม่ถูกต้อง (ต้องอยู่ในรูปแบบ bytes start-end/total)",
      400,
    );
  }
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (start < 0 || end < start || end >= total || total <= 0) {
    throw new AppError(
      "INVALID_CONTENT_RANGE",
      "ช่วงไบต์ใน Content-Range ไม่ถูกต้อง",
      400,
    );
  }
  return { start, end, total };
}

export function isRetryableUploadStatus(httpStatus: number): boolean {
  return httpStatus === 408 || httpStatus === 429 || httpStatus >= 500;
}
