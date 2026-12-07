import type { SupabaseClient } from "@supabase/supabase-js";
import type { RoleSlug } from "@/types/database";

export function deriveSafeUsername(email: string, userId: string): string {
  const localPart = (email.split("@")[0] ?? "user")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);

  const base = localPart.length >= 3 ? localPart : `user_${userId.slice(0, 6)}`;
  return base.slice(0, 32);
}

/**
 * Self-healing profile provisioning for users created directly via
 * Supabase Dashboard -> Authentication -> Users -> Add user.
 * Public sign-ups are disabled, so any confirmed auth.users record with
 * no public.users row was created by the project owner.
 */
export async function ensurePublicUserProfile(
  admin: SupabaseClient,
  authUser: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  },
): Promise<{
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
} | null> {
  const email = (authUser.email ?? "").trim().toLowerCase();
  if (!email) return null;

  // Check if any active super_admin exists; if none, promote first user to super_admin
  const { count: superAdminCount } = await admin
    .from("users")
    .select("id, roles!inner(slug)", { count: "exact", head: true })
    .eq("is_active", true)
    .is("deleted_at", null)
    .eq("roles.slug", "super_admin");

  const targetRoleSlug: RoleSlug =
    (superAdminCount ?? 0) === 0 ? "super_admin" : "admin";

  const { data: roleRow } = await admin
    .from("roles")
    .select("id")
    .eq("slug", targetRoleSlug)
    .single();

  if (!roleRow) return null;

  const metaName =
    typeof authUser.user_metadata?.display_name === "string" &&
    authUser.user_metadata.display_name.trim().length >= 2
      ? authUser.user_metadata.display_name.trim()
      : email.split("@")[0] || "Team Member";

  let username = deriveSafeUsername(email, authUser.id);
  const { data: usernameTaken } = await admin
    .from("users")
    .select("id")
    .ilike("username", username)
    .is("deleted_at", null)
    .maybeSingle();

  if (usernameTaken) {
    username = `${username.slice(0, 25)}_${authUser.id.slice(0, 6)}`;
  }

  const { data: inserted, error } = await admin
    .from("users")
    .insert({
      id: authUser.id,
      email,
      username,
      display_name: metaName,
      role_id: roleRow.id,
      is_active: true,
      must_change_password: false,
    })
    .select(
      "id, email, username, display_name, avatar_url, is_active, must_change_password, suspended_at, last_seen_at, created_at, deleted_at, roles(slug)",
    )
    .single();

  if (error || !inserted) {
    console.error("[AutoProvision] Failed creating public.users row:", error);
    return null;
  }

  return inserted as unknown as ReturnType<typeof ensurePublicUserProfile> extends Promise<infer R> ? R : never;
}
