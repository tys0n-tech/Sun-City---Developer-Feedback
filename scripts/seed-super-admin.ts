/**
 * Bootstrap script to provision the initial Super Admin account for Sun City - Developer Feedback.
 * Usage:
 *   pnpm seed:admin
 *
 * Requires env vars (from .env.local or shell):
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   SEED_ADMIN_EMAIL
 *   SEED_ADMIN_PASSWORD
 *   SEED_ADMIN_USERNAME (optional, default: superadmin)
 *   SEED_ADMIN_NAME (optional, default: Sun City Super Admin)
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadLocalEnv(): void {
  for (const file of [".env.local", ".env"]) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

async function main(): Promise<void> {
  loadLocalEnv();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  const username = (process.env.SEED_ADMIN_USERNAME || "superadmin").toLowerCase();
  const displayName = process.env.SEED_ADMIN_NAME || "Sun City Super Admin";

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.",
    );
  }
  if (!email || !password || password.length < 10) {
    throw new Error(
      "Missing SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD (minimum 10 characters).",
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: role, error: roleError } = await supabase
    .from("roles")
    .select("id")
    .eq("slug", "super_admin")
    .single();

  if (roleError || !role) {
    throw new Error(
      `Role 'super_admin' not found. Run SQL migrations first. (${roleError?.message})`,
    );
  }

  const { data: existingProfile } = await supabase
    .from("users")
    .select("id, email")
    .ilike("email", email)
    .is("deleted_at", null)
    .maybeSingle();

  if (existingProfile) {
    console.log(`Super Admin already exists: ${existingProfile.email} (${existingProfile.id})`);
    return;
  }

  const { data: authCreated, error: authError } =
    await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName, username },
    });

  if (authError || !authCreated.user) {
    throw new Error(`Failed creating Supabase Auth user: ${authError?.message}`);
  }

  const { error: insertError } = await supabase.from("users").insert({
    id: authCreated.user.id,
    email: email.toLowerCase(),
    username,
    display_name: displayName,
    role_id: role.id,
    is_active: true,
    must_change_password: false,
  });

  if (insertError) {
    await supabase.auth.admin.deleteUser(authCreated.user.id);
    throw new Error(`Failed inserting public.users row: ${insertError.message}`);
  }

  await supabase.from("activity_logs").insert({
    actor_id: authCreated.user.id,
    action: "user_created",
    target_type: "user",
    target_id: authCreated.user.id,
    metadata: { seeded: true, role: "super_admin" },
  });

  console.log(`Seeded Super Admin successfully: ${email} (@${username})`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
