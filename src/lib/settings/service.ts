import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getServerEnv } from "@/lib/env";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { AppError } from "@/lib/errors";
import type {
  GoogleDriveAuthMode,
  StorageProviderType,
} from "@/types/database";
import {
  APP_BRAND_NAME,
  type PublicSystemSettings,
} from "@/types/domain";

export interface ResolvedSystemSettings {
  workspace_name: string;
  admins_can_view_all_ideas: boolean;
  storage_provider: StorageProviderType;
  storage_fallback_enabled: boolean;
  google_drive_auth_mode: GoogleDriveAuthMode;
  google_drive_folder_id: string;
  google_drive_oauth_client_id: string;
  google_drive_oauth_client_secret: string;
  google_drive_oauth_refresh_token: string;
  google_drive_oauth_account_email: string;
  google_drive_service_account_json: string;
  google_drive_service_account_email: string;
  google_drive_chunk_size_bytes: number;
  max_file_size_mb: number;
  allowed_mime_types: string[];
}

export interface SettingsPatch {
  workspace_name?: string;
  admins_can_view_all_ideas?: boolean;
  storage_provider?: StorageProviderType;
  storage_fallback_enabled?: boolean;
  google_drive_auth_mode?: GoogleDriveAuthMode;
  google_drive_folder_id?: string;
  google_drive_oauth_client_id?: string;
  google_drive_oauth_client_secret?: string;
  google_drive_oauth_refresh_token?: string | null;
  google_drive_oauth_account_email?: string;
  google_drive_service_account_json?: string;
  google_drive_chunk_size_bytes?: number;
  max_file_size_mb?: number;
  allowed_mime_types?: string[];
}

function tryDecrypt(encValue: unknown, hexKey: string): string {
  if (typeof encValue !== "string" || !encValue.trim()) return "";
  if (!hexKey) return "";
  try {
    return decryptSecret(encValue, hexKey);
  } catch {
    return "";
  }
}

function parseEnvServiceAccount(raw: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) return trimmed;
  try {
    return Buffer.from(trimmed, "base64").toString("utf8");
  } catch {
    return "";
  }
}

function extractServiceAccountEmail(jsonStr: string): string {
  if (!jsonStr) return "";
  try {
    const parsed = JSON.parse(jsonStr) as { client_email?: string };
    return typeof parsed.client_email === "string" ? parsed.client_email : "";
  } catch {
    return "";
  }
}

export function maskSystemSettings(
  resolved: ResolvedSystemSettings,
): PublicSystemSettings {
  return {
    workspace_name: resolved.workspace_name,
    admins_can_view_all_ideas: resolved.admins_can_view_all_ideas,
    storage_provider: resolved.storage_provider,
    storage_fallback_enabled: resolved.storage_fallback_enabled,
    google_drive_auth_mode: resolved.google_drive_auth_mode,
    google_drive_folder_id: resolved.google_drive_folder_id,
    google_drive_oauth_client_id: resolved.google_drive_oauth_client_id,
    google_drive_oauth_configured: Boolean(
      resolved.google_drive_oauth_client_id &&
        resolved.google_drive_oauth_client_secret,
    ),
    google_drive_oauth_connected: Boolean(
      resolved.google_drive_oauth_client_id &&
        resolved.google_drive_oauth_client_secret &&
        resolved.google_drive_oauth_refresh_token,
    ),
    google_drive_oauth_account_email: resolved.google_drive_oauth_account_email,
    google_drive_service_account_configured: Boolean(
      resolved.google_drive_service_account_json,
    ),
    google_drive_service_account_email:
      resolved.google_drive_service_account_email ||
      extractServiceAccountEmail(resolved.google_drive_service_account_json),
    google_drive_chunk_size_bytes: resolved.google_drive_chunk_size_bytes,
    max_file_size_mb: resolved.max_file_size_mb,
    allowed_mime_types: resolved.allowed_mime_types,
  };
}

let cachedSettings: { value: ResolvedSystemSettings; expiresAt: number } | null =
  null;

export function invalidateSettingsCache(): void {
  cachedSettings = null;
}

export async function getSystemSettings(
  bypassCache = false,
): Promise<ResolvedSystemSettings> {
  if (!bypassCache && cachedSettings && cachedSettings.expiresAt > Date.now()) {
    return cachedSettings.value;
  }

  const admin = createAdminSupabaseClient();
  const env = getServerEnv();
  const { data, error } = await admin.from("system_settings").select("key, value");
  if (error) {
    throw new AppError(
      "SETTINGS_FETCH_FAILED",
      `ไม่สามารถโหลดการตั้งค่าระบบได้: ${error.message}`,
      503,
    );
  }

  const map = new Map<string, unknown>();
  for (const row of data ?? []) {
    map.set(row.key, row.value);
  }

  const dbClientSecret = tryDecrypt(
    map.get("google_drive_oauth_client_secret_enc"),
    env.settingsEncryptionKey,
  );
  const dbRefreshToken = tryDecrypt(
    map.get("google_drive_oauth_refresh_token_enc"),
    env.settingsEncryptionKey,
  );
  const dbServiceAccount = tryDecrypt(
    map.get("google_drive_service_account_enc"),
    env.settingsEncryptionKey,
  );

  const serviceAccountJson =
    dbServiceAccount || parseEnvServiceAccount(env.googleDriveServiceAccountJson);

  const resolved: ResolvedSystemSettings = {
    workspace_name:
      typeof map.get("workspace_name") === "string"
        ? (map.get("workspace_name") as string)
        : APP_BRAND_NAME,
    admins_can_view_all_ideas:
      typeof map.get("admins_can_view_all_ideas") === "boolean"
        ? (map.get("admins_can_view_all_ideas") as boolean)
        : true,
    storage_provider:
      map.get("storage_provider") === "google_drive"
        ? "google_drive"
        : "supabase",
    storage_fallback_enabled:
      typeof map.get("storage_fallback_enabled") === "boolean"
        ? (map.get("storage_fallback_enabled") as boolean)
        : true,
    google_drive_auth_mode:
      map.get("google_drive_auth_mode") === "service_account"
        ? "service_account"
        : "oauth",
    google_drive_folder_id:
      (typeof map.get("google_drive_folder_id") === "string"
        ? (map.get("google_drive_folder_id") as string)
        : "") || env.googleDriveFolderId,
    google_drive_oauth_client_id:
      (typeof map.get("google_drive_oauth_client_id") === "string"
        ? (map.get("google_drive_oauth_client_id") as string)
        : "") || env.googleDriveOAuthClientId,
    google_drive_oauth_client_secret:
      dbClientSecret || env.googleDriveOAuthClientSecret,
    google_drive_oauth_refresh_token:
      dbRefreshToken || env.googleDriveOAuthRefreshToken,
    google_drive_oauth_account_email:
      typeof map.get("google_drive_oauth_account_email") === "string"
        ? (map.get("google_drive_oauth_account_email") as string)
        : "",
    google_drive_service_account_json: serviceAccountJson,
    google_drive_service_account_email:
      (typeof map.get("google_drive_service_account_email") === "string"
        ? (map.get("google_drive_service_account_email") as string)
        : "") || extractServiceAccountEmail(serviceAccountJson),
    google_drive_chunk_size_bytes:
      typeof map.get("google_drive_chunk_size_bytes") === "number"
        ? (map.get("google_drive_chunk_size_bytes") as number)
        : 2 * 1024 * 1024,
    max_file_size_mb:
      typeof map.get("max_file_size_mb") === "number"
        ? (map.get("max_file_size_mb") as number)
        : 25,
    allowed_mime_types: Array.isArray(map.get("allowed_mime_types"))
      ? (map.get("allowed_mime_types") as string[])
      : ["image/jpeg", "image/png", "image/webp", "image/gif"],
  };

  cachedSettings = { value: resolved, expiresAt: Date.now() + 15_000 };
  return resolved;
}

export async function getPublicSystemSettings(): Promise<PublicSystemSettings> {
  return maskSystemSettings(await getSystemSettings());
}

export async function updateSystemSettings(
  patch: SettingsPatch,
  actorId: string,
): Promise<PublicSystemSettings> {
  const admin = createAdminSupabaseClient();
  const { settingsEncryptionKey } = getServerEnv();
  const rows: Array<{
    key: string;
    value: unknown;
    is_secret: boolean;
    updated_by: string;
    updated_at: string;
  }> = [];
  const now = new Date().toISOString();

  const push = (key: string, value: unknown, isSecret = false) => {
    rows.push({
      key,
      value,
      is_secret: isSecret,
      updated_by: actorId,
      updated_at: now,
    });
  };

  if (patch.workspace_name !== undefined)
    push("workspace_name", patch.workspace_name);
  if (patch.admins_can_view_all_ideas !== undefined)
    push("admins_can_view_all_ideas", patch.admins_can_view_all_ideas);
  if (patch.storage_provider !== undefined)
    push("storage_provider", patch.storage_provider);
  if (patch.storage_fallback_enabled !== undefined)
    push("storage_fallback_enabled", patch.storage_fallback_enabled);
  if (patch.google_drive_auth_mode !== undefined)
    push("google_drive_auth_mode", patch.google_drive_auth_mode);
  if (patch.google_drive_folder_id !== undefined)
    push("google_drive_folder_id", patch.google_drive_folder_id);
  if (patch.google_drive_oauth_client_id !== undefined)
    push("google_drive_oauth_client_id", patch.google_drive_oauth_client_id);
  if (patch.google_drive_oauth_account_email !== undefined)
    push(
      "google_drive_oauth_account_email",
      patch.google_drive_oauth_account_email,
    );
  if (patch.google_drive_chunk_size_bytes !== undefined)
    push("google_drive_chunk_size_bytes", patch.google_drive_chunk_size_bytes);
  if (patch.max_file_size_mb !== undefined)
    push("max_file_size_mb", patch.max_file_size_mb);
  if (patch.allowed_mime_types !== undefined)
    push("allowed_mime_types", patch.allowed_mime_types);

  if (patch.google_drive_oauth_client_secret !== undefined) {
    if (patch.google_drive_oauth_client_secret === "") {
      push("google_drive_oauth_client_secret_enc", null, true);
    } else {
      push(
        "google_drive_oauth_client_secret_enc",
        encryptSecret(
          patch.google_drive_oauth_client_secret,
          settingsEncryptionKey,
        ),
        true,
      );
    }
  }

  if (patch.google_drive_oauth_refresh_token !== undefined) {
    if (!patch.google_drive_oauth_refresh_token) {
      push("google_drive_oauth_refresh_token_enc", null, true);
    } else {
      push(
        "google_drive_oauth_refresh_token_enc",
        encryptSecret(
          patch.google_drive_oauth_refresh_token,
          settingsEncryptionKey,
        ),
        true,
      );
    }
  }

  if (patch.google_drive_service_account_json !== undefined) {
    const raw = patch.google_drive_service_account_json.trim();
    if (!raw) {
      push("google_drive_service_account_enc", null, true);
      push("google_drive_service_account_email", "", false);
    } else {
      let parsed: { client_email?: string; private_key?: string };
      try {
        parsed = JSON.parse(raw) as {
          client_email?: string;
          private_key?: string;
        };
      } catch {
        throw new AppError(
          "INVALID_SERVICE_ACCOUNT_JSON",
          "Service Account JSON ไม่ถูกต้อง กรุณาตรวจสอบรูปแบบ JSON",
          400,
        );
      }
      if (!parsed.client_email || !parsed.private_key) {
        throw new AppError(
          "INVALID_SERVICE_ACCOUNT_JSON",
          "Service Account JSON ต้องมี client_email และ private_key",
          400,
        );
      }
      push(
        "google_drive_service_account_enc",
        encryptSecret(raw, settingsEncryptionKey),
        true,
      );
      push("google_drive_service_account_email", parsed.client_email, false);
    }
  }

  if (rows.length > 0) {
    const { error } = await admin
      .from("system_settings")
      .upsert(rows, { onConflict: "key" });
    if (error) {
      throw new AppError(
        "SETTINGS_UPDATE_FAILED",
        `ไม่สามารถบันทึกการตั้งค่าได้: ${error.message}`,
        500,
      );
    }
    invalidateSettingsCache();
  }

  return maskSystemSettings(await getSystemSettings(true));
}
