import crypto from "node:crypto";
import { AppError } from "@/lib/errors";
import type { ResolvedSystemSettings } from "@/lib/settings/service";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive";

interface CachedToken {
  cacheKey: string;
  token: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

function base64Url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export async function getGoogleDriveAccessToken(
  settings: ResolvedSystemSettings,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const mode = settings.google_drive_auth_mode;
  const cacheKey =
    mode === "oauth"
      ? `oauth:${settings.google_drive_oauth_client_id}:${settings.google_drive_oauth_refresh_token.slice(-10)}`
      : `sa:${settings.google_drive_service_account_email}`;

  if (
    cachedToken &&
    cachedToken.cacheKey === cacheKey &&
    cachedToken.expiresAt > Date.now() + 60_000
  ) {
    return cachedToken.token;
  }

  if (mode === "oauth") {
    if (
      !settings.google_drive_oauth_client_id ||
      !settings.google_drive_oauth_client_secret ||
      !settings.google_drive_oauth_refresh_token
    ) {
      throw new AppError(
        "GOOGLE_DRIVE_NOT_CONNECTED",
        "ยังไม่ได้เชื่อมต่อบัญชี Google Drive (OAuth 2.0) กรุณาตั้งค่าและกดเชื่อมต่อในหน้า /admin/settings",
        400,
      );
    }

    const body = new URLSearchParams({
      client_id: settings.google_drive_oauth_client_id,
      client_secret: settings.google_drive_oauth_client_secret,
      refresh_token: settings.google_drive_oauth_refresh_token,
      grant_type: "refresh_token",
    });

    const res = await fetchImpl(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const json = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!res.ok || !json.access_token) {
      throw new AppError(
        "GOOGLE_DRIVE_OAUTH_EXPIRED",
        `ไม่สามารถขอ Access Token จาก Google OAuth 2.0 ได้ (${json.error_description ?? json.error ?? res.status}) กรุณาเชื่อมต่อ Google Drive ใหม่ใน /admin/settings`,
        401,
      );
    }

    cachedToken = {
      cacheKey,
      token: json.access_token,
      expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
    };
    return json.access_token;
  }

  // Service Account RS256 JWT assertion
  if (!settings.google_drive_service_account_json) {
    throw new AppError(
      "GOOGLE_DRIVE_SA_NOT_CONFIGURED",
      "ยังไม่ได้ตั้งค่า Service Account JSON สำหรับ Google Workspace Shared Drive",
      400,
    );
  }

  let sa: { client_email?: string; private_key?: string; token_uri?: string };
  try {
    sa = JSON.parse(settings.google_drive_service_account_json) as {
      client_email?: string;
      private_key?: string;
      token_uri?: string;
    };
  } catch {
    throw new AppError(
      "GOOGLE_DRIVE_SA_INVALID",
      "Service Account JSON ไม่ถูกต้อง",
      400,
    );
  }

  if (!sa.client_email || !sa.private_key) {
    throw new AppError(
      "GOOGLE_DRIVE_SA_INVALID",
      "Service Account JSON ไม่มี client_email หรือ private_key",
      400,
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimSet = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: DRIVE_SCOPE,
      aud: sa.token_uri || GOOGLE_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );

  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const res = await fetchImpl(sa.token_uri || GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };

  if (!res.ok || !json.access_token) {
    throw new AppError(
      "GOOGLE_DRIVE_SA_AUTH_FAILED",
      `ไม่สามารถยืนยันตัวตน Service Account ได้ (${json.error_description ?? res.status})`,
      401,
    );
  }

  cachedToken = {
    cacheKey,
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return json.access_token;
}

export function clearGoogleDriveTokenCache(): void {
  cachedToken = null;
}
