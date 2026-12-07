import crypto from "node:crypto";
import { AppError } from "@/lib/errors";

export const OAUTH_STATE_COOKIE = "sc_gdrive_oauth_state";

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%^&*_-";
const ALL = `${UPPER}${LOWER}${DIGITS}${SYMBOLS}`;

function randomChar(charset: string): string {
  return charset[crypto.randomInt(0, charset.length)]!;
}

export function generateTemporaryPassword(length = 16): string {
  const safeLen = Math.max(14, length);
  const chars = [
    randomChar(UPPER),
    randomChar(UPPER),
    randomChar(LOWER),
    randomChar(LOWER),
    randomChar(DIGITS),
    randomChar(DIGITS),
    randomChar(SYMBOLS),
    randomChar(SYMBOLS),
  ];

  while (chars.length < safeLen) {
    chars.push(randomChar(ALL));
  }

  // Fisher-Yates cryptographic shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  return chars.join("");
}

export function buildDeletedAuthEmail(userId: string): string {
  return `deleted+${userId}@deleted.suncity.local`;
}

export function slugifyCategory(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || `cat-${Date.now()}`
  );
}

export function signOAuthState(
  userId: string,
  secretKey: string,
): { state: string; cookieValue: string } {
  const key = secretKey.trim();
  if (!key) {
    throw new AppError(
      "MISSING_ENCRYPTION_KEY",
      "ต้องตั้งค่า SETTINGS_ENCRYPTION_KEY ก่อนเชื่อมต่อ Google Drive OAuth",
      500,
    );
  }
  const state = crypto.randomBytes(24).toString("hex");
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const payload = `${state}.${userId}.${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", key)
    .update(payload)
    .digest("hex");
  return {
    state,
    cookieValue: `${payload}.${sig}`,
  };
}

export function verifyOAuthStateCookie(
  returnedState: string,
  cookieValue: string | undefined,
  expectedUserId: string,
  secretKey: string,
): boolean {
  const key = secretKey.trim();
  if (!returnedState || !cookieValue || !key) return false;
  const parts = cookieValue.split(".");
  if (parts.length !== 4) return false;
  const [state, userId, expiresAtStr, sig] = parts;
  if (!state || !userId || !expiresAtStr || !sig) return false;
  if (state !== returnedState || userId !== expectedUserId) return false;
  if (Number(expiresAtStr) < Date.now()) return false;

  const expectedSig = crypto
    .createHmac("sha256", key)
    .update(`${state}.${userId}.${expiresAtStr}`)
    .digest("hex");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
