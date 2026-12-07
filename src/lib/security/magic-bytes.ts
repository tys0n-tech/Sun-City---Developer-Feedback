import { AppError } from "@/lib/errors";

export type SupportedImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif";

export function detectImageMimeFromBytes(
  bytes: Uint8Array,
): SupportedImageMime | null {
  if (!bytes || bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function assertValidImageMagicBytes(
  bytes: Uint8Array,
  declaredMime: string,
  allowedMimes: string[],
): SupportedImageMime {
  if (!bytes || bytes.length === 0) {
    throw new AppError(
      "INVALID_FILE_SIGNATURE",
      "ไฟล์ว่างเปล่าหรือไม่สามารถตรวจสอบประเภทไฟล์ได้",
      400,
    );
  }

  const detected = detectImageMimeFromBytes(bytes);
  if (!detected) {
    throw new AppError(
      "INVALID_FILE_SIGNATURE",
      "ตรวจพบประเภทไฟล์ไม่ถูกต้อง (Invalid file signature)",
      400,
    );
  }

  const normalizedDeclared = declaredMime.toLowerCase();
  if (!allowedMimes.includes(detected)) {
    throw new AppError(
      "DISALLOWED_FILE_TYPE",
      `ระบบไม่อนุญาตให้อัปโหลดไฟล์ประเภท ${detected}`,
      400,
    );
  }

  if (normalizedDeclared !== detected) {
    throw new AppError(
      "MIME_SIGNATURE_MISMATCH",
      `เนื้อหาไฟล์ (${detected}) ไม่ตรงกับประเภทที่ระบุ (${normalizedDeclared})`,
      400,
    );
  }

  return detected;
}

const SAFE_DOWNLOAD_IMAGE_MIMES: ReadonlySet<SupportedImageMime> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export function sanitizeDownloadImageMime(
  rawMime: string | null | undefined,
): SupportedImageMime {
  const base = (rawMime ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (SAFE_DOWNLOAD_IMAGE_MIMES.has(base as SupportedImageMime)) {
    return base as SupportedImageMime;
  }
  throw new AppError(
    "UNSAFE_MEDIA_TYPE",
    "ประเภทไฟล์แนบไม่ปลอดภัยสำหรับการแสดงผล",
    400,
  );
}
