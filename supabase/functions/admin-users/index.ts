// Supabase Edge Function: admin-users
// Deploy with: supabase functions deploy admin-users
// Handles Super Admin privileged user operations (create, reset password, suspend, delete)
// so SUPABASE_SERVICE_ROLE_KEY NEVER leaves Supabase servers.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: { message: "กรุณาเข้าสู่ระบบ" } }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: caller },
      error: callerErr,
    } = await callerClient.auth.getUser();

    if (callerErr || !caller) {
      return json({ error: { message: "เซสชันไม่ถูกต้อง" } }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerProfile } = await admin
      .from("users")
      .select("id, is_active, deleted_at, roles(slug)")
      .eq("id", caller.id)
      .maybeSingle();

    const callerRole = Array.isArray(callerProfile?.roles)
      ? callerProfile?.roles[0]?.slug
      : (callerProfile?.roles as { slug?: string } | null)?.slug;

    if (
      !callerProfile ||
      !callerProfile.is_active ||
      callerProfile.deleted_at ||
      callerRole !== "super_admin"
    ) {
      return json(
        { error: { message: "เฉพาะ Super Admin เท่านั้นที่ทำรายการนี้ได้" } },
        403,
      );
    }

    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "create") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const username = String(body.username ?? "").trim().toLowerCase();
      const displayName = String(body.displayName ?? "").trim();
      const roleSlug = String(body.role ?? "admin");
      const tempPassword =
        String(body.temporaryPassword ?? "").trim() || generateTempPassword();

      if (!email || !username || !displayName) {
        return json({ error: { message: "กรุณากรอกข้อมูลให้ครบถ้วน" } }, 400);
      }

      const { data: roleRow } = await admin
        .from("roles")
        .select("id")
        .eq("slug", roleSlug)
        .single();
      if (!roleRow) {
        return json({ error: { message: "ไม่พบบทบาทที่เลือก" } }, 400);
      }

      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: { display_name: displayName, username },
        });

      if (createErr || !created.user) {
        return json(
          { error: { message: createErr?.message || "สร้างบัญชีไม่สำเร็จ" } },
          400,
        );
      }

      const { error: profileErr } = await admin.from("users").upsert(
        {
          id: created.user.id,
          email,
          username,
          display_name: displayName,
          role_id: roleRow.id,
          is_active: true,
          must_change_password: true,
          created_by: caller.id,
        },
        { onConflict: "id" },
      );

      if (profileErr) {
        await admin.auth.admin.deleteUser(created.user.id);
        return json({ error: { message: profileErr.message } }, 400);
      }

      await admin.from("activity_logs").insert({
        actor_id: caller.id,
        action: "create_user",
        target_type: "user",
        target_id: created.user.id,
        metadata: { email, username, role: roleSlug },
      });

      return json({
        data: {
          user: { id: created.user.id, email, username, display_name: displayName },
          temporaryPassword: tempPassword,
        },
      });
    }

    if (action === "reset_password") {
      const targetId = String(body.userId ?? "");
      const tempPassword =
        String(body.temporaryPassword ?? "").trim() || generateTempPassword();
      const { error: updErr } = await admin.auth.admin.updateUserById(
        targetId,
        { password: tempPassword },
      );
      if (updErr) {
        return json({ error: { message: updErr.message } }, 400);
      }
      await admin
        .from("users")
        .update({ must_change_password: true })
        .eq("id", targetId);

      await admin.from("activity_logs").insert({
        actor_id: caller.id,
        action: "reset_password",
        target_type: "user",
        target_id: targetId,
      });

      return json({ data: { temporaryPassword: tempPassword } });
    }

    if (action === "suspend") {
      const targetId = String(body.userId ?? "");
      const isActive = Boolean(body.isActive);
      if (targetId === caller.id) {
        return json(
          { error: { message: "ไม่สามารถระงับบัญชีของตัวเองได้" } },
          400,
        );
      }
      await admin
        .from("users")
        .update({
          is_active: isActive,
          suspended_at: isActive ? null : new Date().toISOString(),
        })
        .eq("id", targetId);
      await admin.from("activity_logs").insert({
        actor_id: caller.id,
        action: isActive ? "activate_user" : "suspend_user",
        target_type: "user",
        target_id: targetId,
      });
      return json({ data: { ok: true } });
    }

    if (action === "delete") {
      const targetId = String(body.userId ?? "");
      if (targetId === caller.id) {
        return json({ error: { message: "ไม่สามารถลบบัญชีของตัวเองได้" } }, 400);
      }
      await admin
        .from("users")
        .update({ is_active: false, deleted_at: new Date().toISOString() })
        .eq("id", targetId);
      await admin.auth.admin.updateUserById(targetId, { ban_duration: "876000h" });
      await admin.from("activity_logs").insert({
        actor_id: caller.id,
        action: "delete_user",
        target_type: "user",
        target_id: targetId,
      });
      return json({ data: { ok: true } });
    }

    return json({ error: { message: "Unknown action" } }, 400);
  } catch (err) {
    return json(
      { error: { message: err instanceof Error ? err.message : "Server error" } },
      500,
    );
  }
});
