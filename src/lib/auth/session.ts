import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { AppError } from "@/lib/errors";
import { evaluateUserGate, type GateCheckInput, type GateResult } from "@/lib/auth/gate";
import type { RoleSlug } from "@/types/database";
import type { UserProfile } from "@/types/domain";

export { evaluateUserGate, type GateCheckInput, type GateResult };

interface RawUserWithRole {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_active: boolean;
  must_change_password: boolean;
  suspended_at: string | null;
  last_seen_at: string | null;
  created_at: string;
  deleted_at: string | null;
  roles: { slug: RoleSlug } | { slug: RoleSlug }[] | null;
}

export function mapUserProfile(row: RawUserWithRole): UserProfile {
  const roleObj = Array.isArray(row.roles) ? row.roles[0] : row.roles;
  const role: RoleSlug = roleObj?.slug ?? "admin";
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    display_name: row.display_name,
    avatar_url: row.avatar_url,
    role,
    is_active: row.is_active,
    must_change_password: row.must_change_password,
    suspended_at: row.suspended_at,
    last_seen_at: row.last_seen_at,
    created_at: row.created_at,
    deleted_at: row.deleted_at,
  };
}

const profileCache = new Map<
  string,
  { profile: UserProfile; expiresAt: number }
>();

const verifiedTokenCache = new Map<
  string,
  { userId: string; expiresAt: number }
>();

export function invalidateUserProfileCache(userId?: string): void {
  if (userId) {
    profileCache.delete(userId);
    for (const [hash, entry] of verifiedTokenCache.entries()) {
      if (entry.userId === userId) verifiedTokenCache.delete(hash);
    }
  } else {
    profileCache.clear();
    verifiedTokenCache.clear();
  }
}

export async function getOptionalSession(): Promise<{
  user: UserProfile;
  supabase: SupabaseClient;
} | null> {
  const supabase = await createServerSupabaseClient();
  let authUserId: string | null = null;

  // Fast local session check + 15s verified-token cache avoids repeating ~200ms GoTrue HTTP round-trips
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const accessToken = session?.access_token;
  const tokenHash = accessToken
    ? crypto.createHash("sha256").update(accessToken).digest("hex")
    : null;

  if (tokenHash) {
    const cachedToken = verifiedTokenCache.get(tokenHash);
    if (cachedToken && cachedToken.expiresAt > Date.now()) {
      authUserId = cachedToken.userId;
    }
  }

  if (!authUserId) {
    const {
      data: { user: authUser },
      error,
    } = await supabase.auth.getUser();

    if (error || !authUser) return null;
    authUserId = authUser.id;

    if (tokenHash) {
      if (verifiedTokenCache.size > 500) verifiedTokenCache.clear();
      verifiedTokenCache.set(tokenHash, {
        userId: authUserId,
        expiresAt: Date.now() + 15_000,
      });
    }
  }

  const cached = profileCache.get(authUserId);
  if (cached && cached.expiresAt > Date.now()) {
    return { user: cached.profile, supabase };
  }

  const admin = createAdminSupabaseClient();
  const { data: profileRow, error: profileErr } = await admin
    .from("users")
    .select(
      "id, email, username, display_name, avatar_url, is_active, must_change_password, suspended_at, last_seen_at, created_at, deleted_at, roles(slug)",
    )
    .eq("id", authUserId)
    .single();

  if (profileErr || !profileRow) return null;
  const user = mapUserProfile(profileRow as unknown as RawUserWithRole);
  profileCache.set(authUserId, {
    profile: user,
    expiresAt: Date.now() + 10_000,
  });
  return { user, supabase };
}

export async function requireAuth(options?: {
  allowForcePasswordChange?: boolean;
}): Promise<{ user: UserProfile; supabase: SupabaseClient }> {
  const session = await getOptionalSession();
  if (!session) {
    throw new AppError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนดำเนินการ", 401);
  }

  const gate = evaluateUserGate(session.user, {
    allowForcePasswordChange: options?.allowForcePasswordChange,
  });

  if (!gate.ok) {
    if (gate.code === "ACCOUNT_SUSPENDED") {
      await session.supabase.auth.signOut().catch(() => {});
    }
    throw new AppError(gate.code, gate.message, gate.status);
  }

  return session;
}

export async function requireRole(
  allowed: RoleSlug[],
  options?: { allowForcePasswordChange?: boolean },
): Promise<{ user: UserProfile; supabase: SupabaseClient }> {
  const ctx = await requireAuth(options);
  if (!allowed.includes(ctx.user.role)) {
    throw new AppError(
      "FORBIDDEN",
      "คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้",
      403,
    );
  }
  return ctx;
}
