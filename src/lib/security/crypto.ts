import crypto from "node:crypto";
import { AppError } from "@/lib/errors";

const ALGO = "aes-256-gcm";
const PREFIX = "v1";

function parseKey(hexKey: string): Buffer {
  const normalized = hexKey.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new AppError(
      "INVALID_ENCRYPTION_KEY",
      "SETTINGS_ENCRYPTION_KEY ต้องเป็นรหัส hex ขนาด 64 ตัวอักษร (32 bytes)",
      500,
    );
  }
  return Buffer.from(normalized, "hex");
}

export function encryptSecret(plaintext: string, hexKey: string): string {
  const key = parseKey(hexKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(payload: string, hexKey: string): string {
  const key = parseKey(hexKey);
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new AppError("DECRYPT_FAILED", "รูปแบบข้อมูลเข้ารหัสไม่ถูกต้อง", 500);
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const data = Buffer.from(dataHex, "hex");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new AppError("DECRYPT_FAILED", "ข้อมูลเข้ารหัสเสียหาย", 500);
  }
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}
